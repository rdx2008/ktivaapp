import {
  CanActivate,
  ConflictException,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  and,
  communityGroups,
  count,
  courses,
  desc,
  domains,
  eq,
  gt,
  loginCodes,
  lt,
  platformSessions,
  platformSettings,
  posts,
  tenants,
  users,
  type Database,
  type UserRow,
} from '@plataforma/db';
import {
  defaultTheme,
  type CreateTenantInput,
  type PlatformLoginInput,
  type PlatformOverview,
  type PlatformSettings,
} from '@plataforma/shared';
import { readCookie } from '../auth/auth.guard';
import { hashPassword } from '../auth/password';
import type { AppRequest } from '../common/request-context';
import { config, publicUrlForHost } from '../config';
import { DB } from '../database.module';

export const PLATFORM_COOKIE = 'psid';
const SESSION_HOURS = 12;
const CODE_SECONDS = 60;
const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

const sha256 = (s: string) => createHash('sha256').update(s).digest();
const sha256hex = (s: string) => sha256(s).toString('hex');
/** Compara sem vazar pelo tempo de resposta em que posição as strings diferem. */
const sameSecret = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b));

@Injectable()
export class PlatformAdminService {
  /** Tentativas erradas recentes (em memória: o login do dono é um só). */
  private fails: number[] = [];

  constructor(@Inject(DB) private readonly db: Database) {}

  /* ═════════════════════════════ login ═════════════════════════════ */

  async login(input: PlatformLoginInput): Promise<{ token: string; expiresAt: Date }> {
    if (!config.platformAdminEmail || !config.platformAdminPassword) {
      throw new UnauthorizedException('Painel desligado: defina PLATFORM_ADMIN_EMAIL e PLATFORM_ADMIN_PASSWORD no servidor');
    }
    const now = Date.now();
    this.fails = this.fails.filter((t) => now - t < FAIL_WINDOW_MS);
    if (this.fails.length >= MAX_FAILS) throw new HttpException('Muitas tentativas. Aguarde 15 minutos.', 429);

    const okEmail = sameSecret(input.email, config.platformAdminEmail);
    const okPass = sameSecret(input.password, config.platformAdminPassword);
    if (!okEmail || !okPass) {
      this.fails.push(now);
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now + SESSION_HOURS * 60 * 60 * 1000);
    await this.db.delete(platformSessions).where(lt(platformSessions.expiresAt, new Date()));
    await this.db.insert(platformSessions).values({ tokenHash: sha256hex(token), expiresAt });
    return { token, expiresAt };
  }

  async isValid(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    const rows = await this.db
      .select({ h: platformSessions.tokenHash })
      .from(platformSessions)
      .where(and(eq(platformSessions.tokenHash, sha256hex(token)), gt(platformSessions.expiresAt, new Date())))
      .limit(1);
    return rows.length > 0;
  }

  async logout(token: string) {
    await this.db.delete(platformSessions).where(eq(platformSessions.tokenHash, sha256hex(token)));
  }

  /* ═════════════════════════════ configurações ═════════════════════════════ */

  async settings(): Promise<PlatformSettings> {
    const [row] = await this.db.select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
    return { signupOpen: row?.signupOpen ?? true };
  }

  async updateSettings(s: PlatformSettings): Promise<void> {
    await this.db
      .insert(platformSettings)
      .values({ id: 1, signupOpen: s.signupOpen })
      .onConflictDoUpdate({ target: platformSettings.id, set: { signupOpen: s.signupOpen } });
  }

  /* ═════════════════════════════ clientes ═════════════════════════════ */

  async overview(): Promise<PlatformOverview> {
    const countBy = async (table: typeof courses | typeof posts) => {
      const rows = await this.db.select({ tenantId: table.tenantId, n: count() }).from(table).groupBy(table.tenantId);
      return new Map(rows.map((r) => [r.tenantId, Number(r.n)]));
    };
    const [settings, rows, hosts, people, courseCounts, postCounts] = await Promise.all([
      this.settings(),
      this.db.select().from(tenants).orderBy(desc(tenants.createdAt)),
      this.db.select({ tenantId: domains.tenantId, hostname: domains.hostname, kind: domains.kind }).from(domains),
      this.db.select({ tenantId: users.tenantId, role: users.role, name: users.name, email: users.email, createdAt: users.createdAt }).from(users),
      countBy(courses),
      countBy(posts),
    ]);
    return {
      adminEmail: config.platformAdminEmail,
      settings,
      tenants: rows.map((t) => {
        const mine = people.filter((p) => p.tenantId === t.id);
        const owner = mine.filter((p) => p.role === 'owner').sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
        const host = hosts.find((h) => h.tenantId === t.id && h.kind === 'subdomain') ?? hosts.find((h) => h.tenantId === t.id);
        return {
          id: t.id,
          name: t.name,
          slug: t.slug,
          url: publicUrlForHost(host?.hostname ?? `${t.slug}.${config.platformDomain}`),
          owner: owner ? { name: owner.name, email: owner.email } : null,
          memberCount: mine.filter((p) => p.role === 'member').length,
          courseCount: courseCounts.get(t.id) ?? 0,
          postCount: postCounts.get(t.id) ?? 0,
          suspended: Boolean(t.suspendedAt),
          createdAt: t.createdAt.toISOString(),
        };
      }),
    };
  }

  async createTenant(body: CreateTenantInput) {
    const hostname = `${body.slug}.${config.platformDomain}`;
    const taken = await this.db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, body.slug)).limit(1);
    if (taken.length) throw new ConflictException('Este endereço já está em uso');

    const passwordHash = await hashPassword(body.password);
    const tenant = await this.db.transaction(async (tx) => {
      const [t] = await tx
        .insert(tenants)
        .values({ slug: body.slug, name: body.platformName, theme: { ...defaultTheme } })
        .returning();
      await tx.insert(domains).values({ tenantId: t.id, hostname, kind: 'subdomain', verifiedAt: new Date() });
      await tx.insert(users).values({ tenantId: t.id, email: body.email, name: body.ownerName, passwordHash, role: 'owner' });
      // Toda plataforma nasce com um grupo aberto na comunidade.
      await tx.insert(communityGroups).values({ tenantId: t.id, name: 'Geral', description: 'Converse com toda a comunidade.' });
      return t;
    });
    return {
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
      url: publicUrlForHost(hostname),
      loginUrl: `${publicUrlForHost(hostname)}/entrar`,
    };
  }

  async setSuspended(tenantId: string, suspended: boolean) {
    const r = await this.db
      .update(tenants)
      .set({ suspendedAt: suspended ? new Date() : null })
      .where(eq(tenants.id, tenantId))
      .returning({ id: tenants.id });
    if (!r.length) throw new NotFoundException('Cliente não encontrado');
  }

  /* ═════════════════════════════ acesso de suporte ═════════════════════════════ */

  /** Gera um link de uso único (60 s) que abre o painel do cliente como o dono dele. */
  async supportLoginUrl(tenantId: string): Promise<string> {
    const [owner] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.role, 'owner')))
      .orderBy(users.createdAt)
      .limit(1);
    if (!owner) throw new NotFoundException('Cliente sem dono cadastrado');
    const [host] = await this.db.select({ hostname: domains.hostname }).from(domains).where(eq(domains.tenantId, tenantId)).limit(1);
    if (!host) throw new NotFoundException('Cliente sem endereço');

    const code = randomBytes(32).toString('base64url');
    await this.db.delete(loginCodes).where(lt(loginCodes.expiresAt, new Date()));
    await this.db.insert(loginCodes).values({
      codeHash: sha256hex(code),
      tenantId,
      userId: owner.id,
      expiresAt: new Date(Date.now() + CODE_SECONDS * 1000),
    });
    return `${publicUrlForHost(host.hostname)}/api/auth/handoff?code=${code}`;
  }

  /** Troca o código pelo usuário. O código é apagado na leitura: só funciona uma vez. */
  async redeemLoginCode(tenantId: string, code: string): Promise<UserRow | null> {
    const [row] = await this.db
      .delete(loginCodes)
      .where(and(eq(loginCodes.codeHash, sha256hex(code)), eq(loginCodes.tenantId, tenantId)))
      .returning();
    if (!row || row.expiresAt < new Date()) return null;
    const [user] = await this.db.select().from(users).where(and(eq(users.id, row.userId), eq(users.tenantId, tenantId))).limit(1);
    return user ?? null;
  }
}

export function platformToken(req: AppRequest): string | undefined {
  return readCookie(req.headers.cookie, PLATFORM_COOKIE);
}

/** Só no domínio principal e com sessão do dono da plataforma. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly admin: PlatformAdminService) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const req = ec.switchToHttp().getRequest<AppRequest>();
    if (!req.ctx?.isPlatform) throw new NotFoundException();
    if (!(await this.admin.isValid(platformToken(req)))) throw new UnauthorizedException('Faça login para continuar');
    return true;
  }
}
