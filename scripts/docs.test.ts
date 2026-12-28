import { expect, test } from 'bun:test';
import { lost } from './docs';

const FILES = ['README.md', 'docs', 'docs/a.md', 'docs/a.png', 'src', 'src/keys.ts'];
const says = (text: string, path = 'docs/a.md') =>
  lost(
    [
      { path, text },
      { path: 'README.md', text: '# Sift\n\n## What it sends, and where\n\n```\n# Not a heading\n```\n' },
    ],
    (p) => FILES.includes(p),
    ['check'],
  );

test('a link leads to a file and a heading that are there', () => {
  expect(
    says('[a](../README.md) [b](../README.md#what-it-sends-and-where) ![c](a.png) [d](https://example.com/x)'),
  ).toEqual([]);
  expect(says('# Top\n\n[a](#top)')).toEqual([]);
  expect(says('[a](b.md)')).toEqual(['docs/a.md links to b.md, which is not there']);
  expect(says('<img src="b.png">')).toHaveLength(1);
  expect(says('[a](../README.md#not-a-heading)')).toEqual([
    'docs/a.md links to ../README.md#not-a-heading, but README.md has no such heading',
  ]);
});

test('a path and a command that a document names are there', () => {
  expect(says('`src/keys.ts`, `src/`, `acme/web`, `src/<name>/` and `bun run check`')).toEqual([]);
  expect(says('`src/gone.ts`')).toEqual(['docs/a.md names src/gone.ts, which is not there']);
  expect(says('`bun run gone`')).toEqual(['docs/a.md says bun run gone, which package.json does not have']);
});

test('an example in a block is not a link, and the words of a release stay as they were', () => {
  expect(says('```\n[a](b.md)\n```')).toEqual([]);
  expect(says('[a](b.md)', 'docs/releases/1.0.0.md')).toEqual([]);
});
