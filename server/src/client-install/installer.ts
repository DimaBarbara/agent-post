import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = ['setup.mjs', 'config.mjs', 'check-inbox.mjs', 'watch-inbox.mjs', 'instructions.md'];

/** One self-contained script, so a developer can connect without access to the repository. */
export function installer(url: string): string {
  const dir = process.env.CLIENT_DIR ?? join(__dirname, '..', '..', '..', 'client');
  const files = Object.fromEntries(FILES.map((name) => [name, readFileSync(join(dir, name), 'utf8')]));
  return `// agent-post installer. Run: node agent-post-install.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const files = ${JSON.stringify(files)};
const dir = mkdtempSync(join(tmpdir(), 'agent-post-'));
try {
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  process.argv = [process.argv[0], join(dir, 'setup.mjs'), '--url', ${JSON.stringify(url)}];
  await import(pathToFileURL(join(dir, 'setup.mjs')).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
`;
}
