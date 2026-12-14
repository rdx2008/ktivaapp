import { Inject, Injectable } from '@nestjs/common';
import { domains, eq, tenants, type Database, type TenantRow } from '@plataforma/db';
import { resolveTheme, themeSchema, type PublicTenant, type UpdateThemeInput } from '@plataforma/shared';
import { DB } from '../database.module';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findByHostname(hostname: string): Promise<TenantRow | null> {
    const rows = await this.db
      .select({ tenant: tenants })
      .from(domains)
      .innerJoin(tenants, eq(domains.tenantId, tenants.id))
      .where(eq(domains.hostname, hostname))
      .limit(1);
    return rows[0]?.tenant ?? null;
  }

  async findById(id: string): Promise<TenantRow | null> {
    if (!UUID_RE.test(id)) return null;
    const rows = await this.db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    return rows[0] ?? null;
  }

  toPublic(t: TenantRow): PublicTenant {
    return { id: t.id, slug: t.slug, name: t.name, theme: resolveTheme(t.theme), suspended: Boolean(t.suspendedAt) };
  }

  async updateTheme(t: TenantRow, patch: UpdateThemeInput): Promise<PublicTenant> {
    const theme = themeSchema.parse({ ...resolveTheme(t.theme), ...patch });
    const [row] = await this.db.update(tenants).set({ theme }).where(eq(tenants.id, t.id)).returning();
    return this.toPublic(row);
  }
}
