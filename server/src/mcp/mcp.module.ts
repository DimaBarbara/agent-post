import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { McpController } from './mcp.controller';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [McpController],
})
export class McpModule {}
