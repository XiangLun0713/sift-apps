import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const under = (folder: string) =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .map((p) => `${folder}/${p.replaceAll('\\', '/')}`)
    .filter((p) => /\.(tsx?|js|rs)$/.test(p) && !p.includes('node_modules'));
/** Who names something of the second judgement. */
const naming = (folders: string[], find: RegExp) =>
  folders
    .flatMap(under)
    .filter((p) => !p.startsWith('src/weigh/') && !p.startsWith('src-tauri/src/weigh'))
    .filter((p) => find.test(readFileSync(join(root, p), 'utf8')))
    .sort();

/**
 * The rating, the hold, the fast lane, sorting, filters, plugins and the phone must never see the second judgement. Do
 * not add a file here to make this pass: using it for more than its page is a decision for the owner.
 */
test('only the page of your own record sees the second judgement', () => {
  expect(naming(['src', 'phone'], /['"][./\w]*\/weigh(?:\/[\w./]*)?['"]/)).toEqual([
    'src/api.ts',
    'src/judgement/index.tsx',
  ]);
  expect(naming(['src', 'phone'], /\bapi\.(?:weigh|weighed|setTruer)\b/)).toEqual([]);
  expect(naming(['src', 'phone'], /['"](?:weigh|weighed|set_truer)['"]/)).toEqual(['src/api/weigh.ts']);
});

test('on the Rust side it is only stored, asked for and carried along after a merge', () => {
  expect(naming(['src-tauri/src'], /\bweigh(?:ed)?\b/)).toEqual([
    'src-tauri/src/allowed.rs',
    'src-tauri/src/claude.rs',
    'src-tauri/src/commands/mod.rs',
    'src-tauri/src/commands/weigh.rs',
    'src-tauri/src/main.rs',
    'src-tauri/src/store.rs',
  ]);
});
