const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'pglite://.data/db',
  /** Domínio raiz da plataforma. Cada cliente ganha <slug>.<platformDomain>. */
  platformDomain: (env.PLATFORM_DOMAIN ?? 'localhost').toLowerCase(),
  /** Usado só para montar links (ex.: após criar a plataforma). */
  publicScheme: env.PUBLIC_SCHEME ?? 'http',
  publicPort: env.PUBLIC_PORT ?? '3000',
  /** Login do painel do dono da plataforma (/plataforma). Sem os dois, o painel fica desligado. */
  platformAdminEmail: (env.PLATFORM_ADMIN_EMAIL ?? '').trim().toLowerCase(),
  platformAdminPassword: env.PLATFORM_ADMIN_PASSWORD ?? '',
  sessionDays: Number(env.SESSION_DAYS ?? 30),
  // Cookie "Secure" só quando o site é servido por HTTPS; num domínio de teste em http:// o navegador o descartaria.
  cookieSecure: (env.PUBLIC_SCHEME ?? 'http') === 'https',
};

export function publicUrlForHost(hostname: string): string {
  const port = config.publicPort && !['80', '443'].includes(config.publicPort) ? `:${config.publicPort}` : '';
  return `${config.publicScheme}://${hostname}${port}`;
}
