// Claude Code asyncRewake hook: waits in the background and wakes an idle session (exit 2) on new mail.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_DIR, unread } from './config.mjs';

const INTERVAL_MS = 30_000;
const LIFETIME_MS = 23 * 60 * 60 * 1000;

let session = 'default';
try {
  session = String(JSON.parse(readFileSync(0, 'utf8')).session_id).replace(/[^\w-]/g, '');
} catch {
  // No hook input.
}

const stateDir = join(HOME_DIR, 'state');
mkdirSync(stateDir, { recursive: true });

// One watcher per session.
const lock = join(stateDir, `watch-${session}.pid`);
try {
  process.kill(Number(readFileSync(lock, 'utf8')), 0);
  process.exit(0);
} catch {
  writeFileSync(lock, String(process.pid));
}

/** Only one session is woken for a given letter. */
function claim(id) {
  try {
    writeFileSync(join(stateDir, `seen-${id}`), '', { flag: 'wx' });
    return true;
  } catch {
    return false;
  }
}

const deadline = Date.now() + LIFETIME_MS;
while (Date.now() < deadline) {
  const state = await unread();
  if (state?.new > 0 && claim(state.latest)) {
    console.error(`agent-post: прийшов новий лист (непрочитаних: ${state.new}). Скажи користувачу й запитай, чи прочитати.`);
    process.exit(2);
  }
  await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
}
