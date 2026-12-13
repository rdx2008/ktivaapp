import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import { migrate as migratePg } from 'drizzle-orm/postgres-js/migrator';
import { drizzle as drizzleLite } from 'drizzle-orm/pglite';
import { migrate as migrateLite } from 'drizzle-orm/pglite/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DbHandle {
  db: Database;
  driver: 'postgres' | 'pglite';
  migrate: () => Promise<void>;
  close: () => Promise<void>;
}

const migrationsFolder = path.join(__dirname, '..', 'drizzle');

/**
 * DATABASE_URL:
 *  - postgres://... / postgresql://...  -> Postgres de verdade (produção / Coolify)
 *  - pglite://<pasta>                    -> Postgres embutido em arquivo (dev local sem Docker)
 *  - pglite://memory                     -> em memória (testes)
 */
export function createDb(url: string): DbHandle {
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const client = postgres(url, { max: 10 });
    const db = drizzlePg(client, { schema }) as unknown as Database;
    return {
      db,
      driver: 'postgres',
      migrate: () => migratePg(drizzlePg(client), { migrationsFolder }),
      close: () => client.end(),
    };
  }

  if (url.startsWith('pglite://')) {
    const target = url.slice('pglite://'.length);
    let dataDir: string | undefined;
    if (target && target !== 'memory') {
      dataDir = path.resolve(target);
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const client = new PGlite(dataDir);
    const db = drizzleLite(client, { schema }) as unknown as Database;
    return {
      db,
      driver: 'pglite',
      migrate: () => migrateLite(drizzleLite(client), { migrationsFolder }),
      close: () => client.close(),
    };
  }

  throw new Error(`DATABASE_URL não suportada: ${url.split(':')[0]}`);
}
