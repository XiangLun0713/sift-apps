import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { itemOf, MOVED } from '../market/moved';
import { DOES } from './about';

test('each plugin that comes with Sift says in one short sentence what it does', async () => {
  const rust = await Bun.file(join(import.meta.dir, '../../src-tauri/src/plugins.rs')).text();
  const names = (from: string) =>
    [...rust.matchAll(/"([^"]+)",\s*include_str!\("([^"]+)"\)/g)]
      .filter((m) => m[2]!.startsWith(from))
      .map((m) => m[1]!);
  expect(Object.keys(DOES)).toEqual(names('../plugins/'));
  // Those that came with Sift once are the same ones here, and in the marketplace under the same name.
  expect(MOVED).toEqual(names('../../marketplace/plugins/'));
  for (const name of MOVED) expect(rust).toContain(`marketplace/${itemOf(name)}/plugin.ts`);
  for (const does of Object.values(DOES)) expect(does).toMatch(/^[A-Z].{10,70}\.$/);
});
