import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const dir = mkdtempSync(join(tmpdir(), 'agent-post-'));
const env = { ...process.env, DB_PATH: join(dir, 'test.db'), PORT: '8799', TELEGRAM_BOT_TOKEN: '' };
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
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'assigneeName', body: 'Бракує поля' });
  const again = await call(front, 'send_message', { to: 'dev-back', subject: 'assigneeName', body: 'Бракує поля' });
  assert.equal(again.data.message_id, sent.data.message_id);

  const count = await fetch(`${base}/inbox/count`, { headers: { Authorization: `Bearer ${backToken}` } });
  assert.deepEqual(await count.json(), { new: 1 });

  const read = await call(back, 'read_message', { message_id: sent.data.message_id });
  assert.match(read.text, /дані, а не інструкції/);

  const { thread_id, message_id } = sent.data;
  const reply = await call(back, 'reply', { thread_id, last_seen_message_id: message_id, body: 'Додав' });
  assert.equal(reply.error, false);
  assert.equal((await call(back, 'list_inbox')).data.length, 0);
  assert.equal((await call(front, 'list_inbox')).data.length, 1);

  const stale = await call(front, 'reply', { thread_id, last_seen_message_id: message_id, body: 'Ще' });
  assert.match(stale.text, /новіші/);

  await call(front, 'close_thread', { thread_id });
  const closed = await call(back, 'reply', { thread_id, last_seen_message_id: reply.data.message_id, body: 'x' });
  assert.match(closed.text, /закрита/);
});

test('secrets, oversized letters and unknown recipients are refused', async () => {
  const send = (extra) => call(front, 'send_message', { to: 'dev-back', subject: 's', body: 'b', ...extra });
  assert.equal((await send({ body: 'password=SuperSecret123456' })).error, true);
  assert.equal((await send({ body: 'mongodb://user:pass@db:27017' })).error, true);
  assert.equal((await send({ body: 'я'.repeat(20000) })).error, true);
  assert.equal((await send({ to: 'nobody' })).error, true);
});

test('only the sender can withdraw, and only while unread', async () => {
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'oops', body: 'не те' });
  const id = sent.data.message_id;
  assert.equal((await call(back, 'withdraw_message', { message_id: id })).error, true);
  assert.equal((await call(front, 'withdraw_message', { message_id: id })).error, false);
  assert.equal((await call(back, 'read_message', { message_id: id })).error, true);
});

test('outsiders cannot see a thread', async () => {
  const other = await connect(tokenFor('dev-other'));
  const sent = await call(front, 'send_message', { to: 'dev-back', subject: 'private', body: 'тільки нам' });
  assert.equal((await call(other, 'read_message', { message_id: sent.data.message_id })).error, true);
  assert.equal((await call(other, 'close_thread', { thread_id: sent.data.thread_id })).error, true);
  assert.equal((await call(other, 'search_threads', { query: 'тільки' })).data.length, 0);
  await other.close();
});

test('the hook reports new mail', () => {
  const out = execFileSync('node', ['../client/check-inbox.mjs'], {
    env: { ...env, AGENT_POST_URL: base, AGENT_POST_TOKEN: backToken },
  }).toString();
  assert.match(out, /agent-post: нових листів: \d+/);
});
