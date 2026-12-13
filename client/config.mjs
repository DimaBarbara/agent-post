// Shared by the hooks: settings written by setup.mjs, environment variables win.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOME_DIR = dirname(fileURLToPath(import.meta.url));

export async function unread() {
  let file = {};
  try {
    file = JSON.parse(readFileSync(join(HOME_DIR, 'config.json'), 'utf8'));
  } catch {
    // Not installed through setup.mjs.
  }
  const url = process.env.AGENT_POST_URL ?? file.url;
  const token = process.env.AGENT_POST_TOKEN ?? file.token;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/inbox/count`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null; // The server is offline: hooks must never block a prompt.
  }
}
