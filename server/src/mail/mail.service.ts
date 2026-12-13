import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import { DB } from '../database/database';

export const MAX_BODY_BYTES = 32 * 1024;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(sk|ghp|gho|ghs|github_pat|xoxb|xoxp)[-_][A-Za-z0-9_-]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /\b(password|passwd|secret|api[_-]?key|token)\s*[=:]\s*["']?[A-Za-z0-9+/_-]{12,}/i,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s:/@]+@/i,
];

export interface Draft {
  body: string;
  type?: 'question' | 'release';
  branch?: string;
  commit?: string;
  endpoint?: string;
  file?: string;
}

export class MailError extends Error {}

@Injectable()
export class MailService {
  constructor(@Inject(DB) private readonly db: DatabaseSync) {}

  send(me: string, input: Draft & { to: string; subject: string; project?: string }) {
    if (input.to === me) throw new MailError('You cannot write to yourself.');
    if (!this.db.prepare('SELECT 1 FROM users WHERE address = ?').get(input.to)) {
      throw new MailError(`Unknown recipient "${input.to}". Known: ${this.addresses(me).join(', ') || 'nobody'}.`);
    }
    this.check(input.body, input.subject, input.branch, input.commit, input.endpoint, input.file, input.project);
    const duplicate = this.findDuplicate(me, input.to, input.body, input.subject);
    if (duplicate) return { ...duplicate, duplicate: true };

    const threadId = Number(
      this.db
        .prepare('INSERT INTO threads (subject, project) VALUES (?, ?)')
        .run(input.subject, input.project ?? null).lastInsertRowid,
    );
    const messageId = this.insert(threadId, me, input.to, input);
    return { thread_id: threadId, message_id: messageId };
  }

  reply(me: string, input: Draft & { thread_id: number; last_seen_message_id: number }) {
    const thread = this.thread(me, input.thread_id);
    if (thread.status === 'closed') throw new MailError('The thread is closed. Send a new letter.');
    this.check(input.body, input.branch, input.commit, input.endpoint, input.file);

    const messages = this.messages(input.thread_id);
    const last = messages[messages.length - 1];
    const to = (messages[0].sender === me ? messages[0].recipient : messages[0].sender) as string;
    if (last.sender === me && last.body === input.body) {
      return { thread_id: input.thread_id, message_id: Number(last.id), duplicate: true };
    }
    if (Number(last.id) !== input.last_seen_message_id) {
      throw new MailError(`The thread has newer messages. Read letter ${last.id} first, then reply.`);
    }
    this.db
      .prepare(`UPDATE messages SET status = 'answered'
                WHERE thread_id = ? AND recipient = ? AND status IN ('new', 'read')`)
      .run(input.thread_id, me);
    const messageId = this.insert(input.thread_id, me, to, input);
    return { thread_id: input.thread_id, message_id: messageId };
  }

  inbox(me: string, project?: string) {
    return this.db
      .prepare(
        `SELECT m.id AS message_id, m.thread_id, m.sender AS "from", t.subject, t.project,
                m.type, m.status, m.created_at
         FROM messages m JOIN threads t ON t.id = m.thread_id
         WHERE m.recipient = ? AND m.status IN ('new', 'read') AND t.status = 'open'
           AND (? IS NULL OR t.project = ?)
         ORDER BY m.id`,
      )
      .all(me, project ?? null, project ?? null);
  }

  /** `latest` stays unique even when SQLite reuses ids after letters are deleted. */
  unread(me: string): { new: number; latest: string } {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS n, MAX(id) AS id, MAX(created_at) AS at FROM messages
                WHERE recipient = ? AND status = 'new'`)
      .get(me)!;
    return { new: Number(row.n), latest: row.id ? `${row.id}-${Date.parse(String(row.at))}` : '' };
  }

  read(me: string, messageId: number) {
    const row = this.db.prepare('SELECT thread_id, recipient FROM messages WHERE id = ?').get(messageId);
    const thread = row && this.participates(me, Number(row.thread_id));
    if (!row || !thread || !this.visible(me, messageId)) throw new MailError('No such letter.');
    this.db
      .prepare(`UPDATE messages SET status = 'read' WHERE id = ? AND recipient = ? AND status = 'new'`)
      .run(messageId, me);
    return { thread, messages: this.messages(Number(row.thread_id)) };
  }

  withdraw(me: string, messageId: number) {
    const changed = this.db
      .prepare(`UPDATE messages SET status = 'withdrawn' WHERE id = ? AND sender = ? AND status = 'new'`)
      .run(messageId, me).changes;
    if (!changed) throw new MailError('You can only withdraw your own letter while it is unread.');
    return { withdrawn: messageId };
  }

  search(me: string, query: string) {
    const like = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    return this.db
      .prepare(
        `SELECT t.id AS thread_id, t.subject, t.project, t.status, MAX(m.id) AS last_message_id
         FROM threads t JOIN messages m ON m.thread_id = t.id
         WHERE (m.sender = ? OR m.recipient = ?) AND m.status != 'withdrawn'
           AND (t.subject LIKE ? ESCAPE '\\' OR m.body LIKE ? ESCAPE '\\' OR m.endpoint LIKE ? ESCAPE '\\')
         GROUP BY t.id ORDER BY last_message_id DESC LIMIT 20`,
      )
      .all(me, me, like, like, like);
  }

  close(me: string, threadId: number) {
    this.thread(me, threadId);
    this.db.prepare(`UPDATE threads SET status = 'closed' WHERE id = ?`).run(threadId);
    return { closed: threadId };
  }

  all() {
    return this.db
      .prepare(`SELECT m.thread_id, t.subject, m.sender, m.recipient, m.created_at, m.status, m.body
                FROM messages m JOIN threads t ON t.id = m.thread_id ORDER BY m.thread_id, m.id`)
      .all();
  }

  clear(): void {
    this.db.exec('DELETE FROM messages; DELETE FROM threads;');
  }

  addresses(me: string): string[] {
    return this.db
      .prepare('SELECT address FROM users WHERE address != ? ORDER BY address')
      .all(me)
      .map((row) => String(row.address));
  }

  private check(...parts: (string | undefined)[]) {
    const text = parts.filter(Boolean).join('\n');
    if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
      throw new MailError('The letter is over 32 KB. Shorten it and refer to a commit.');
    }
    if (SECRET_PATTERNS.some((pattern) => pattern.test(text))) {
      throw new MailError('The letter seems to contain a key or a password. Remove it.');
    }
  }

  private insert(threadId: number, from: string, to: string, d: Draft): number {
    return Number(
      this.db
        .prepare(
          `INSERT INTO messages (thread_id, sender, recipient, type, body, branch, commit_sha, endpoint, file, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(threadId, from, to, d.type ?? 'question', d.body, d.branch ?? null, d.commit ?? null,
          d.endpoint ?? null, d.file ?? null, new Date().toISOString()).lastInsertRowid,
    );
  }

  private findDuplicate(from: string, to: string, body: string, subject: string) {
    const row = this.db
      .prepare(
        `SELECT m.id AS message_id, m.thread_id FROM messages m JOIN threads t ON t.id = m.thread_id
         WHERE m.sender = ? AND m.recipient = ? AND m.body = ? AND t.subject = ?
           AND m.status != 'withdrawn' AND m.created_at > ?`,
      )
      .get(from, to, body, subject, new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString());
    return row ? { thread_id: Number(row.thread_id), message_id: Number(row.message_id) } : null;
  }

  private participates(me: string, threadId: number) {
    return this.db
      .prepare(
        `SELECT t.id, t.subject, t.project, t.status FROM threads t
         WHERE t.id = ? AND EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = t.id
           AND (m.sender = ? OR m.recipient = ?))`,
      )
      .get(threadId, me, me);
  }

  private thread(me: string, threadId: number) {
    const thread = this.participates(me, threadId);
    if (!thread || !this.messages(threadId).length) throw new MailError('No such thread.');
    return thread;
  }

  private visible(me: string, messageId: number) {
    return this.db
      .prepare(`SELECT 1 FROM messages WHERE id = ? AND (status != 'withdrawn' OR sender = ?)`)
      .get(messageId, me);
  }

  private messages(threadId: number) {
    return this.db
      .prepare(
        `SELECT id, sender, recipient, type, body, branch, commit_sha AS "commit", endpoint, file,
                status, created_at
         FROM messages WHERE thread_id = ? AND status != 'withdrawn' ORDER BY id`,
      )
      .all(threadId);
  }
}
