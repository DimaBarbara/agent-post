import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InboxController } from './inbox.controller';
import { MailService } from './mail.service';

@Module({
  imports: [AuthModule],
  controllers: [InboxController],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
