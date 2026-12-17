import { ConflictException, HttpException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt, sessions, users, type Database, type UserRow } from '@plataforma/db';
import type { LoginInput, PublicUser, SignupInput } from '@plataforma/shared';
import { config } from '../config';
import { DB } from '../database.module';
import { IntegrationsService } from '../integrations/integrations.service';
import { hashPassword, verifyPassword } from './password';

export interface IssuedSession {
  user: UserRow;
  token: string;
  expiresAt: Date;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// Hash fixo para gastar o mesmo tempo quando o e-mail não existe (evita enumeração por tempo).
const DUMMY_HASH =
  'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

/**
 * Trava de tentativas por conta (cliente + e-mail), em memória.
 * Protege contra adivinhação de senha; com mais de uma instância da API, o lugar disso é o Redis.
 */
class LoginThrottle {
  private readonly fails = new Map<string, number[]>();

  private recent(key: string): number[] {
    const now = Date.now();
    const list = (this.fails.get(key) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
    if (list.length) this.fails.set(key, list);
    else this.fails.delete(key);
    return list;
  }

  assertAllowed(key: string) {
    if (this.recent(key).length >= MAX_FAILS) {
      throw new HttpException('Muitas tentativas. Aguarde 15 minutos e tente de novo.', 429);
    }
  }

  fail(key: string) {
    // Teto de contas acompanhadas: um ataque com e-mails aleatórios não enche a memória.
    if (this.fails.size > 50_000) this.fails.clear();
    this.fails.set(key, [...this.recent(key), Date.now()]);
  }

  reset(key: string) {
    this.fails.delete(key);
  }
}

export function toPublicUser(u: UserRow): PublicUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

@Injectable()
export class AuthService {
  private readonly throttle = new LoginThrottle();

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly integrations: IntegrationsService,
  ) {}

  async signup(tenantId: string, input: SignupInput, userAgent?: string): Promise<IssuedSession> {
    const existing = await this.findUser(tenantId, input.email);
    if (existing) throw new ConflictException('Já existe uma conta com este e-mail');
    const [user] = await this.db
      .insert(users)
      .values({
        tenantId,
        email: input.email,
        name: input.name,
        passwordHash: await hashPassword(input.password),
        role: 'member',
      })
      .returning();
    // Compras feitas antes do cadastro (Hotmart, Kiwify) viram acesso agora.
    await this.integrations.applyPending(tenantId, user);
    return this.createSession(user, userAgent);
  }

  async login(tenantId: string, input: LoginInput, userAgent?: string): Promise<IssuedSession> {
    const key = `${tenantId}:${input.email}`;
    this.throttle.assertAllowed(key);
    const user = await this.findUser(tenantId, input.email);
    const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      this.throttle.fail(key);
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }
    this.throttle.reset(key);
    // Aproveita o login para apagar as sessões vencidas desta pessoa.
    await this.db.delete(sessions).where(and(eq(sessions.userId, user.id), lt(sessions.expiresAt, new Date())));
    return this.createSession(user, userAgent);
  }

  async createSession(user: UserRow, userAgent?: string): Promise<IssuedSession> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + config.sessionDays * 24 * 60 * 60 * 1000);
    await this.db.insert(sessions).values({
      tenantId: user.tenantId,
      userId: user.id,
      tokenHash: sha256(token),
      userAgent: userAgent?.slice(0, 300),
      expiresAt,
    });
    return { user, token, expiresAt };
  }

  /** Valida o token E que ele pertence ao tenant da requisição. */
  async validate(token: string, tenantId: string): Promise<UserRow | null> {
    const rows = await this.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, sha256(token)),
          eq(sessions.tenantId, tenantId),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return rows[0]?.user ?? null;
  }

  async logout(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }

  private async findUser(tenantId: string, email: string): Promise<UserRow | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
      .limit(1);
    return rows[0] ?? null;
  }
}
