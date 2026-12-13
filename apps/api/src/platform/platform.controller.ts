import { Body, ConflictException, Controller, Inject, NotFoundException, Post } from '@nestjs/common';
import { communityGroups, domains, eq, tenants, users, type Database } from '@plataforma/db';
import { createTenantSchema, defaultTheme, type CreateTenantInput } from '@plataforma/shared';
import { hashPassword } from '../auth/password';
import { config, publicUrlForHost } from '../config';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { DB } from '../database.module';

/** Rotas do domínio raiz: onboarding de novos clientes (self-serve). */
@Controller('platform')
export class PlatformController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Post('tenants')
  async createTenant(
    @Ctx() ctx: RequestContext,
    @Body(new ZodPipe(createTenantSchema)) body: CreateTenantInput,
  ) {
    if (!ctx.isPlatform) throw new NotFoundException();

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
      await tx.insert(users).values({
        tenantId: t.id,
        email: body.email,
        name: body.ownerName,
        passwordHash,
        role: 'owner',
      });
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
}
