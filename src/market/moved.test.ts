import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { itemOf, MOVED } from './moved';

test('no plugin comes with Sift, and those that once did are in the marketplace under the same name', async () => {
  const rust = await Bun.file(join(import.meta.dir, '../../src-tauri/src/plugins.rs')).text();
  const all = [...rust.matchAll(/"([^"]+)",\s*include_str!\("([^"]+)"\)/g)].map(([, name, path]) => [name, path]);
  expect(all).toEqual(MOVED.map((name) => [name!, `../../marketplace/${itemOf(name)}/plugin.ts`]));
});
