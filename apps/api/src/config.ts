const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'pglite://.data/db',
  /** Domínio raiz da plataforma. Cada cliente ganha <slug>.<platformDomain>. */
  platformDomain: (env.PLATFORM_DOMAIN ?? 'localhost').toLowerCase(),
  /** Usado só para montar links (ex.: após criar a plataforma). */
  publicScheme: env.PUBLIC_SCHEME ?? 'http',
  publicPort: env.PUBLIC_PORT ?? '3000',
  sessionDays: Number(env.SESSION_DAYS ?? 30),
  cookieSecure: env.NODE_ENV === 'production',
};

export function publicUrlForHost(hostname: string): string {
  const port = config.publicPort && !['80', '443'].includes(config.publicPort) ? `:${config.publicPort}` : '';
  return `${config.publicScheme}://${hostname}${port}`;
}
