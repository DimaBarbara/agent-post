// Connects Claude Code (terminal or the Code tab of the desktop app) and Codex to an semaphore server.
//   node client/setup.mjs --url https://HOST
// The token is asked interactively (or taken from SEMAPHORE_TOKEN). Safe to run again.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const home = homedir();
const flag = process.argv.indexOf('--url');
const url = process.argv[flag + 1]?.replace(/\/(mcp)?\/?$/, '');

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim();
  rl.close();
  return answer;
}

if (flag < 0 || !url?.startsWith('http')) {
  console.error('Usage: node client/setup.mjs --url https://HOST');
  process.exit(1);
}
let previous;
try {
  previous = JSON.parse(readFileSync(join(home, '.semaphore', 'config.json'), 'utf8')).token;
} catch {
  // First install.
}
const token =
  process.env.SEMAPHORE_TOKEN ??
  ((await ask(previous ? 'Token (Enter keeps the current one): ' : 'Token: ')) || previous);
if (!/^[0-9a-f]{64}$/.test(token)) {
  console.error('The token must be 64 characters (0-9, a-f).');
  process.exit(1);
}

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  // Keep the previous version of files we did not create ourselves.
  if (existsSync(path) && !existsSync(`${path}.before-semaphore`)) copyFileSync(path, `${path}.before-semaphore`);
  writeFileSync(path, content);
}
function editJson(path, change) {
  const data = JSON.parse(read(path) || '{}'); // A broken file stops the setup instead of being overwritten.
  change(data);
  write(path, `${JSON.stringify(data, null, 2)}\n`);
}

// Hook scripts and their settings live in one place, independent of the repository folder.
const dir = join(home, '.semaphore');
mkdirSync(dir, { recursive: true });
for (const name of ['config.mjs', 'check-inbox.mjs', 'watch-inbox.mjs']) copyFileSync(join(here, name), join(dir, name));
writeFileSync(join(dir, 'config.json'), JSON.stringify({ url, token }), { mode: 0o600 });
chmodSync(join(dir, 'config.json'), 0o600);
const command = (name) => `node "${join(dir, name).replaceAll('\\', '/')}"`;

const rules = read(join(here, 'instructions.md')).trim();
function addRules(path) {
  const text = read(path);
  // Replace an earlier version of the section so updates do not pile up.
  const rest = text.replace(/^## [^\n]*semaphore\n(?:- .*\n?)*/m, '').trimEnd();
  write(path, `${rest ? `${rest}\n\n` : ''}${rules}\n`);
}

// The project was called agent-post: remove what that install left behind.
function removeAgentPost() {
  const claude = join(home, '.claude.json');
  if (read(claude).includes('agent-post')) editJson(claude, (data) => delete data.mcpServers?.['agent-post']);
  const settings = join(home, '.claude', 'settings.json');
  if (read(settings).includes('agent-post')) {
    editJson(settings, (data) => {
      if (data.permissions?.ask) data.permissions.ask = data.permissions.ask.filter((rule) => !rule.includes('agent-post'));
      for (const [event, entries] of Object.entries(data.hooks ?? {})) {
        data.hooks[event] = entries.filter((entry) => !JSON.stringify(entry).includes('.agent-post'));
      }
    });
  }
  const codex = join(home, '.codex', 'config.toml');
  if (read(codex).includes('# >>> agent-post')) {
    write(codex, read(codex).replace(/\n*# >>> agent-post[\s\S]*?# <<< agent-post\n?/, '\n'));
  }
  for (const path of [join(home, '.claude', 'CLAUDE.md'), join(home, '.codex', 'AGENTS.md')]) {
    if (read(path).includes('agent-post')) write(path, read(path).replace(/^## [^\n]*agent-post\n(?:- .*\n?)*/m, ''));
  }
  rmSync(join(home, '.agent-post'), { recursive: true, force: true });
}
removeAgentPost();

// Claude Code
editJson(join(home, '.claude.json'), (data) => {
  data.mcpServers ??= {};
  data.mcpServers['semaphore'] = { type: 'http', url: `${url}/mcp`, headers: { Authorization: `Bearer ${token}` } };
});
editJson(join(home, '.claude', 'settings.json'), (data) => {
  data.permissions ??= {};
  const asks = ['send_message', 'reply', 'withdraw_message'].map((tool) => `mcp__semaphore__${tool}`);
  data.permissions.ask = [...new Set([...(data.permissions.ask ?? []), ...asks])];
  data.hooks ??= {};
  const add = (event, name, extra = {}) => {
    const hook = { type: 'command', command: command(name), ...extra };
    data.hooks[event] ??= [];
    if (!JSON.stringify(data.hooks[event]).includes(name)) data.hooks[event].push({ hooks: [hook] });
  };
  const watch = { asyncRewake: true, timeout: 86400 };
  add('SessionStart', 'check-inbox.mjs');
  add('UserPromptSubmit', 'check-inbox.mjs');
  add('SessionStart', 'watch-inbox.mjs', watch);
  add('Stop', 'watch-inbox.mjs', watch);
});
addRules(join(home, '.claude', 'CLAUDE.md'));

// Codex
const toml = join(home, '.codex', 'config.toml');
const START = '# >>> semaphore';
const END = '# <<< semaphore';
const existing = read(toml).replace(new RegExp(`\\n*${START}[\\s\\S]*?${END}\\n?`), '\n').trimEnd();
if (existing.includes('[mcp_servers.semaphore]')) {
  console.warn(`Codex: ${toml} already has a manually added semaphore. Remove it and run again.`);
} else {
  const tools = ['send_message', 'reply', 'withdraw_message']
    .map((tool) => `[mcp_servers.semaphore.tools.${tool}]\napproval_mode = "prompt"`)
    .join('\n\n');
  const hooks = ['SessionStart', 'UserPromptSubmit']
    .map((event) => `[[hooks.${event}]]\n[[hooks.${event}.hooks]]\ntype = "command"\ncommand = '${command('check-inbox.mjs')}'`)
    .join('\n\n');
  const block = `${START}
[mcp_servers.semaphore]
url = "${url}/mcp"
http_headers = { "Authorization" = "Bearer ${token}" }

${tools}

${hooks}
${END}`;
  write(toml, `${existing ? `${existing}\n\n` : ''}${block}\n`);
  addRules(join(home, '.codex', 'AGENTS.md'));
}

console.log(`Done. Restart Claude / Codex and ask: "call whoami in semaphore".
In Codex, approve the new hooks with /hooks.`);
