import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { Glob } from 'bun';

/** Those that put what a plugin adds in its place, one line in each. */
const DRAWS = [
  'src/Diff.tsx',
  'src/List.tsx',
  'src/app/BriefColumn.tsx',
  'src/diff/File.tsx',
  'src/panels/CheckLog.tsx',
  'src/panels/Comments.tsx',
  'src/reading-aids/CodeRow.tsx',
];

/**
 * `tag:big` in the search, which you type yourself. It shows the PRs that have the word and changes none of them, and no
 * view that Sift opens by itself has such a filter.
 */
const SEARCHES = ['src/search/tags.ts'];

test('nothing that rates, sorts, holds or approves can see what a plugin says', async () => {
  const root = join(import.meta.dir, '../..');
  const reads: string[] = [];
  for await (const path of new Glob('{src,phone}/**/*.{ts,tsx}').scan(root)) {
    if (path.startsWith('src/plugins/') || path.startsWith('src/api')) continue;
    const text = await Bun.file(join(root, path)).text();
    if (/from '(?:\.\.?\/)+plugins(?:\/[\w-]+)?'|\brunPlugin(?:OnAll)?\b/.test(text)) reads.push(path);
  }
  expect(reads.toSorted()).toEqual([...DRAWS, ...SEARCHES, 'src/features.ts'].toSorted());
  // The phone decides in Rust, which keeps what plugins said for the window alone.
  const rust: string[] = [];
  for await (const path of new Glob('src-tauri/src/**/*.rs').scan(root)) {
    if (/^src-tauri\/src\/(plugins(\.rs|\/)|commands\/|main\.rs|allowed\.rs)|tests\.rs$/.test(path)) continue;
    if (/\bplugins::|"plugin:/.test(await Bun.file(join(root, path)).text())) rust.push(path);
  }
  expect(rust).toEqual([]);
});
