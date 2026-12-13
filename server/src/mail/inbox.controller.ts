import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { Address, TokenGuard } from '../auth/token.guard';
import { MailService } from './mail.service';

/** Polled by the client hooks. */
@Controller('inbox')
@UseGuards(TokenGuard)
export class InboxController {
  constructor(@Inject(MailService) private readonly mail: MailService) {}

  @Get('count')
  count(@Address() me: string) {
    return this.mail.unread(me);
  }
}
