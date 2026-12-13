import { Module } from '@nestjs/common';
import { InstallController } from './client-install/install.controller';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { MailModule } from './mail/mail.module';
import { McpModule } from './mcp/mcp.module';

@Module({
  imports: [DatabaseModule, MailModule, McpModule],
  controllers: [HealthController, InstallController],
})
export class AppModule {}
