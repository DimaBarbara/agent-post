import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import { DB } from './auth.service';

@Injectable()
export class NotifyService {
  private readonly log = new Logger(NotifyService.name);

  constructor(@Inject(DB) private readonly db: DatabaseSync) {}

  /** Best effort: a failed notification never fails the send. The body is not sent to Telegram. */
  async newMessage(to: string, from: string, subject: string): Promise<void> {
    const bot = process.env.TELEGRAM_BOT_TOKEN;
    const chat = this.db.prepare('SELECT telegram_chat_id AS id FROM users WHERE address = ?').get(to)?.id;
    if (!bot || !chat) return;
    try {
      const res = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: `agent-post: лист від ${from}: ${subject}` }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) this.log.warn(`Telegram answered ${res.status}`);
    } catch (error) {
      this.log.warn(`Telegram is unreachable: ${(error as Error).name}`);
    }
  }
}
