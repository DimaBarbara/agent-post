import { Global, Module } from '@nestjs/common';
import { DB, openDb } from './database';
import { MaintenanceService } from './maintenance.service';

@Global()
@Module({
  providers: [{ provide: DB, useFactory: () => openDb() }, MaintenanceService],
  exports: [DB],
})
export class DatabaseModule {}
