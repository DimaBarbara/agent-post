import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import { DB } from '../database/database';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(DB) private readonly db: DatabaseSync) {}

  /** Creates a user or issues a new token (the old one stops working). */
  issueToken(address: string): string {
    const token = randomBytes(32).toString('hex');
    this.db
      .prepare(
        `INSERT INTO users (address, token_hash) VALUES (?, ?)
         ON CONFLICT(address) DO UPDATE SET token_hash = excluded.token_hash`,
      )
      .run(address, hash(token));
    return token;
  }

  addresses(): string[] {
    return this.db.prepare('SELECT address FROM users ORDER BY address').all().map((row) => String(row.address));
  }

  remove(address: string): boolean {
    return this.db.prepare('DELETE FROM users WHERE address = ?').run(address).changes > 0;
  }

  addressFor(authorization: string | undefined): string | null {
    const token = authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return null;
    const row = this.db.prepare('SELECT address FROM users WHERE token_hash = ?').get(hash(token));
    return (row?.address as string) ?? null;
  }
}
