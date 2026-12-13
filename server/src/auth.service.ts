import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';

export const DB = Symbol('DB');

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(DB) private readonly db: DatabaseSync) {}

  /** Creates a user or issues a new token (the old one stops working). */
  issueToken(address: string, telegramChatId?: string): string {
    const token = randomBytes(32).toString('hex');
    this.db
      .prepare(
        `INSERT INTO users (address, token_hash, telegram_chat_id) VALUES (?, ?, ?)
         ON CONFLICT(address) DO UPDATE SET token_hash = excluded.token_hash,
           telegram_chat_id = COALESCE(excluded.telegram_chat_id, users.telegram_chat_id)`,
      )
      .run(address, hash(token), telegramChatId ?? null);
    return token;
  }

  addressFor(authorization: string | undefined): string | null {
    const token = authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return null;
    const row = this.db.prepare('SELECT address FROM users WHERE token_hash = ?').get(hash(token));
    return (row?.address as string) ?? null;
  }
}
