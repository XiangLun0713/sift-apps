import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, show } from './ui';

const out = mkdtempSync(join(tmpdir(), 'sift-ui-'));
let server: ReturnType<typeof show>;
const get = (path: string) => fetch(new URL(path, server.url));
beforeAll(async () => {
  await build(out);
  server = show(0, out);
});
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
  for (const path of new Bun.Glob('*.js').scanSync(out))
    expect(await Bun.file(join(out, path)).text()).not.toContain('react-dom-client.development');
});
test('only built files can be asked for', async () => {
  expect((await get('/package.json')).status).toBe(404);
  expect((await get('/..%2fpackage.json')).status).toBe(404);
});
