import { Global, Inject, Injectable, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { createDb, type DbHandle } from '@plataforma/db';
import { config } from './config';

export const DB = 'DB';
const DB_HANDLE = 'DB_HANDLE';

@Injectable()
class DbLifecycle implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}
  async onApplicationShutdown() {
    await this.handle.close();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DB_HANDLE,
      useFactory: async (): Promise<DbHandle> => {
        const handle = createDb(config.databaseUrl);
        await handle.migrate();
        new Logger('Database').log(`Banco pronto (${handle.driver}), migrações aplicadas`);
        return handle;
      },
    },
    { provide: DB, useFactory: (h: DbHandle) => h.db, inject: [DB_HANDLE] },
    DbLifecycle,
  ],
  exports: [DB],
})
export class DatabaseModule {}
