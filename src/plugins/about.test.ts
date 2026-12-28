import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { DOES } from './about';

test('each plugin that comes with Sift says in one short sentence what it does', async () => {
  const rust = await Bun.file(join(import.meta.dir, '../../src-tauri/src/plugins.rs')).text();
  const names = [...rust.matchAll(/"([^"]+)",\s*include_str!\("\.\.\/plugins\//g)].map((m) => m[1]!);
  expect(names.length).toBeGreaterThan(5);
  expect(Object.keys(DOES)).toEqual(names);
  for (const does of Object.values(DOES)) expect(does).toMatch(/^[A-Z].{10,70}\.$/);
});
