import { expect, test } from 'bun:test';
import type { Rows } from '../app/useRows';
import { nextFiles } from './useAhead';

const list = (...prs: [string, string[] | null][]) =>
  [
    { items: prs.map(([key, files]) => ({ prs: [{ key, files: files?.map((path) => ({ path })) ?? null }] })) },
  ] as unknown as Rows['shown'];
const paths = (all: ReturnType<typeof nextFiles>) => all.map((files) => files.map((f) => f.path).join());

test('the two PRs after the one you are in are laid out ahead', () => {
  const shown = list(['a', ['a.ts']], ['b', ['b.ts']], ['c', ['c.ts']], ['d', ['d.ts']]);
  expect(paths(nextFiles(shown, 'a'))).toEqual(['b.ts', 'c.ts']);
  expect(paths(nextFiles(shown, 'c'))).toEqual(['d.ts']);
  expect(paths(nextFiles(shown, 'd'))).toEqual([]);
  expect(paths(nextFiles(shown))).toEqual([]);
});

test('a PR whose files are still on their way is left out, and its place is not given to another', () => {
  expect(paths(nextFiles(list(['a', ['a.ts']], ['b', null], ['c', ['c.ts']], ['d', ['d.ts']]), 'a'))).toEqual(['c.ts']);
});
