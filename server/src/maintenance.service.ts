import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import { DB } from './auth.service';
import { backup, purge } from './maintenance';

@Injectable()
export class MaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(MaintenanceService.name);
  private timer?: NodeJS.Timeout;

  constructor(@Inject(DB) private readonly db: DatabaseSync) {}

  onModuleInit(): void {
    this.run();
    this.timer = setInterval(() => this.run(), 24 * 60 * 60 * 1000);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private run(): void {
    try {
      backup(this.db);
      const removed = purge(this.db, Number(process.env.RETENTION_DAYS ?? 90));
      if (removed) this.log.log(`Removed ${removed} old threads`);
    } catch (error) {
      this.log.error(`Maintenance failed: ${(error as Error).message}`);
    }
  }
}
