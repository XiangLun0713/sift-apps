import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, show } from './ui';

const out = mkdtempSync(join(tmpdir(), 'sift-ui-'));
let server: ReturnType<typeof show>;
const get = (path: string) => fetch(new URL(path, server.url));
beforeAll(async () => {
  // A Mac that scans new files builds slowly the first time, and 5 seconds were too few.
  await build(out);
  server = show(0, out);
}, 30_000);
afterAll(async () => {
  await server.stop(true);
  rmSync(out, { recursive: true, force: true });
});

test('everything the page asks for was built', async () => {
  const html = await (await get('/')).text();
  const asked = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]!);
  expect(asked).toHaveLength(2);
  for (const path of asked) expect((await get(path)).status).toBe(200);
});
test('the app gets the small React, not the one for developers', async () => {
  // A Mac that scans new files opens a large one slowly the first time, and 5 seconds were too few.
  for (const path of new Bun.Glob('*.js').scanSync(out))
    expect(await Bun.file(join(out, path)).text()).not.toContain('react-dom-client.development');
}, 30_000);
test('only built files can be asked for', async () => {
  expect((await get('/package.json')).status).toBe(404);
  expect((await get('/..%2fpackage.json')).status).toBe(404);
});
test('the terminal is a page of its own, and Sift does not carry its code along', async () => {
  const html = await (await get('/terminal/')).text();
  const asked = [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => m[1]!);
  // The Rust side serves these by name.
  expect(asked.sort()).toEqual(['index.css', 'index.js']);
  expect(html).not.toMatch(/<style[\s>]/);
  expect(await (await get('/terminal/index.js')).text()).toContain('xterm-helper');
  for (const path of new Bun.Glob('*.{js,css}').scanSync(out))
    expect(await Bun.file(join(out, path)).text()).not.toContain('xterm-helper');
});
