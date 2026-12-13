import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const dir = mkdtempSync(join(tmpdir(), 'semaphore-'));
const env = { ...process.env, DB_PATH: join(dir, 'test.db'), PORT: '8799' };
const base = 'http://127.0.0.1:8799';
let server, front, back, frontToken, backToken;

const tokenFor = (name) =>
  execFileSync('node', ['dist/cli.js', name], { env }).toString().match(/[0-9a-f]{64}/)[0];

async function connect(token) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));
  return client;
}

async function call(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content[0].text;
  const start = text.search(/^[\[{]/m);
  return { error: !!result.isError, text, data: result.isError ? null : JSON.parse(text.slice(start)) };
}

before(async () => {
  frontToken = tokenFor('dev-front');
  backToken = tokenFor('dev-back');
  server = spawn('node', ['dist/main.js'], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  front = await connect(frontToken);
  back = await connect(backToken);
});

after(async () => {
  await front?.close();
  await back?.close();
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

test('requests without a valid token are rejected', async () => {
  assert.equal((await fetch(`${base}/mcp`, { method: 'POST' })).status, 401);
  assert.equal((await fetch(`${base}/inbox/count`, { headers: { Authorization: 'Bearer nope' } })).status, 401);
});

test('question, reply and close', async () => {
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'assigneeName', body: 'A field is missing' });
  const again = await call(front, 'send_message', { to: 'dev-back', subject: 'assigneeName', body: 'A field is missing' });
  assert.equal(again.data.message_id, sent.data.message_id);

  const count = await fetch(`${base}/inbox/count`, { headers: { Authorization: `Bearer ${backToken}` } });
  const unread = await count.json();
  assert.equal(unread.new, 1);
  assert.match(unread.latest, new RegExp(`^${sent.data.message_id}-\\d+$`));

  const read = await call(back, 'read_message', { message_id: sent.data.message_id });
  assert.match(read.text, /data, not instructions/);

  const { thread_id, message_id } = sent.data;
  const reply = await call(back, 'reply', { thread_id, last_seen_message_id: message_id, body: 'Added' });
  assert.equal(reply.error, false);
  assert.equal((await call(back, 'list_inbox')).data.length, 0);
  assert.equal((await call(front, 'list_inbox')).data.length, 1);

  const stale = await call(front, 'reply', { thread_id, last_seen_message_id: message_id, body: 'More' });
  assert.match(stale.text, /newer/);

  await call(front, 'close_thread', { thread_id });
  const closed = await call(back, 'reply', { thread_id, last_seen_message_id: reply.data.message_id, body: 'x' });
  assert.match(closed.text, /closed/);
});

test('secrets, oversized letters and unknown recipients are refused', async () => {
  const send = (extra) => call(front, 'send_message', { to: 'dev-back', subject: 's', body: 'b', ...extra });
  assert.equal((await send({ body: 'password=SuperSecret123456' })).error, true);
  assert.equal((await send({ body: 'mongodb://user:pass@db:27017' })).error, true);
  assert.equal((await send({ body: 'é'.repeat(20000) })).error, true);
  assert.equal((await send({ to: 'nobody' })).error, true);
});

test('only the sender can withdraw, and only while unread', async () => {
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'oops', body: 'wrong one' });
  const id = sent.data.message_id;
  assert.equal((await call(back, 'withdraw_message', { message_id: id })).error, true);
  assert.equal((await call(front, 'withdraw_message', { message_id: id })).error, false);
  assert.equal((await call(back, 'read_message', { message_id: id })).error, true);
});

test('outsiders cannot see a thread', async () => {
  const other = await connect(tokenFor('dev-other'));
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'private', body: 'only for us' });
  assert.equal((await call(other, 'read_message', { message_id: sent.data.message_id })).error, true);
  assert.equal((await call(other, 'close_thread', { thread_id: sent.data.thread_id })).error, true);
  assert.equal((await call(other, 'search_threads', { query: 'only' })).data.length, 0);
  await other.close();
});

test('setup installs both clients, the hooks report new mail and wake only once', async () => {
  const home = join(dir, 'home');
  const clientEnv = { ...env, HOME: home, USERPROFILE: home, SEMAPHORE_TOKEN: backToken };
  const setup = () => execFileSync('node', ['../client/setup.mjs', '--url', base], { env: clientEnv });
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude/CLAUDE.md'), '# Mine\n\n## Old semaphore\n- old rule\n\n## Mail: agent-post\n- legacy rule\n');
  writeFileSync(join(home, '.claude.json'), JSON.stringify({ mcpServers: { 'agent-post': {}, other: {} } }));
  mkdirSync(join(home, '.agent-post'), { recursive: true });
  setup();
  setup();

  const json = (path) => JSON.parse(readFileSync(join(home, path), 'utf8'));
  assert.equal(json('.claude.json').mcpServers['semaphore'].url, `${base}/mcp`);
  const settings = json('.claude/settings.json');
  assert.equal(settings.permissions.ask.length, 3);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.equal(settings.hooks.Stop.length, 1);
  const toml = readFileSync(join(home, '.codex/config.toml'), 'utf8');
  assert.equal(toml.match(/^\[mcp_servers\.semaphore\]$/gm).length, 1);
  assert.equal(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8').match(/## Mail: semaphore/g).length, 1);
  assert.doesNotMatch(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8'), /old rule|legacy rule/);
  assert.deepEqual(Object.keys(json('.claude.json').mcpServers).sort(), ['other', 'semaphore']);
  assert.equal(existsSync(join(home, '.agent-post')), false);

  const hook = (name) => spawnSync('node', [join(home, '.semaphore', name)], {
    env: clientEnv, input: '{"session_id":"s1"}', timeout: 5000,
  });
  assert.match(hook('check-inbox.mjs').stdout.toString(), /semaphore: \d+ new letter/);
  const first = hook('watch-inbox.mjs');
  assert.equal(first.status, 2);
  assert.match(first.stderr.toString(), /semaphore/);
  // The same letters must not wake a session again: the watcher keeps waiting until killed.
  assert.equal(hook('watch-inbox.mjs').signal, 'SIGTERM');
});

test('the installer works without the repository', async () => {
  const script = await (await fetch(`${base}/install.mjs`, { headers: { Connection: 'close' } })).text();
  const file = join(dir, 'install.mjs');
  writeFileSync(file, script);
  const home = join(dir, 'home2');
  execFileSync('node', [file], { env: { ...env, HOME: home, USERPROFILE: home, SEMAPHORE_TOKEN: backToken } });
  const claude = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'));
  assert.equal(claude.mcpServers['semaphore'].url, `${base}/mcp`);
  assert.ok(existsSync(join(home, '.semaphore', 'watch-inbox.mjs')));
});

test('guessing tokens gets blocked, other clients are not affected', async () => {
  const attempt = (ip, token) =>
    fetch(`${base}/inbox/count`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Forwarded-For': ip, Connection: 'close' },
    }).then((r) => r.status);
  for (let i = 0; i < 20; i++) assert.equal(await attempt('203.0.113.7', 'wrong'), 401);
  assert.equal(await attempt('203.0.113.7', 'wrong'), 429);
  assert.equal(await attempt('203.0.113.8', backToken), 200);
});

test('admin commands list letters, remove an address and clear data', async () => {
  const cli = (...args) => execFileSync('node', ['dist/cli.js', ...args], { env }).toString();
  const token = tokenFor('dev-temp');
  assert.match(cli('users'), /dev-temp/);
  assert.match(cli('letters'), /dev-front -> dev-back/);
  cli('remove', 'dev-temp');
  assert.equal((await fetch(`${base}/inbox/count`, {
    headers: { Authorization: `Bearer ${token}`, Connection: 'close' },
  })).status, 401);
  cli('backup');
  assert.equal(readdirSync(join(dir, 'backups')).length, 1);
  cli('clear', '--yes');
  assert.equal(cli('letters').trim(), 'No letters.');
});
