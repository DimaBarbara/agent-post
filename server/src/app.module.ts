import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AuthService, DB } from './auth.service';
import { openDb } from './db';
import { MailService } from './mail.service';
import { NotifyService } from './notify.service';

@Module({
  controllers: [AppController],
  providers: [{ provide: DB, useFactory: () => openDb() }, AuthService, NotifyService, MailService],
})
export class AppModule {}
