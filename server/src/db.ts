import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDb(path = process.env.DB_PATH ?? 'data/agent-post.db'): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      address TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      telegram_chat_id TEXT
    );
    CREATE TABLE IF NOT EXISTS threads (
      id INTEGER PRIMARY KEY,
      subject TEXT NOT NULL,
      project TEXT,
      status TEXT NOT NULL DEFAULT 'open'
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      sender TEXT NOT NULL,
      recipient TEXT NOT NULL,
      type TEXT NOT NULL,
      body TEXT NOT NULL,
      branch TEXT,
      commit_sha TEXT,
      endpoint TEXT,
      file TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS messages_inbox ON messages(recipient, status);
  `);
  return db;
}
