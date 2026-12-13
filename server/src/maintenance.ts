import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const KEEP_BACKUPS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const dbPath = () => process.env.DB_PATH ?? 'data/agent-post.db';

/** One copy per day next to the database, the last KEEP_BACKUPS are kept. */
export function backup(db: DatabaseSync): string {
  const dir = join(dirname(dbPath()), 'backups');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `agent-post-${new Date().toISOString().slice(0, 10)}.db`);
  rmSync(file, { force: true });
  db.prepare('VACUUM INTO ?').run(file);
  const copies = readdirSync(dir).filter((name) => name.endsWith('.db')).sort();
  for (const old of copies.slice(0, -KEEP_BACKUPS)) rmSync(join(dir, old));
  return file;
}

/** Deletes threads with no activity for `days` days and nothing unread. 0 turns it off. */
export function purge(db: DatabaseSync, days: number): number {
  if (!(days > 0)) return 0;
  const before = new Date(Date.now() - days * DAY_MS).toISOString();
  const stale = db
    .prepare(
      `SELECT thread_id AS id FROM messages GROUP BY thread_id
       HAVING MAX(created_at) < ? AND SUM(status = 'new') = 0`,
    )
    .all(before);
  for (const { id } of stale) {
    db.prepare('DELETE FROM messages WHERE thread_id = ?').run(id as number);
    db.prepare('DELETE FROM threads WHERE id = ?').run(id as number);
  }
  return stale.length;
}
