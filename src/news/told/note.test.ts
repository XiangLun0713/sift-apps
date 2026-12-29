import { expect, test } from 'bun:test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NOTES } from './note';
import { fileOf } from './Picture';
import { PICTURES } from './pictures';

const docs = join(import.meta.dir, '../../../docs/told');
/** Every value under a key called `pic`, wherever it is. */
const pics = (of: unknown): string[] =>
  of && typeof of === 'object'
    ? Object.entries(of).flatMap(([key, value]) => (key === 'pic' ? [value as string] : pics(value)))
    : [];
const files = NOTES.flatMap((n) => pics(n).flatMap((p) => ['light', 'dark'].map((theme) => fileOf(p, theme))));

test('every picture of a note is there, with its size and its blurred copy, and no other is shipped', () => {
  const used = [...new Set(files)].sort();
  expect(Object.keys(PICTURES).sort()).toEqual(used);
  for (const name of used) expect(existsSync(join(docs, `${name}.webp`)), name).toBe(true);
  expect(readdirSync(docs)).toHaveLength(used.length);
});

test('each version has a name of its own, with the next letter each time', () => {
  const first = [...NOTES].reverse().map((n) => n.name[0]);
  expect(first).toEqual([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].slice(0, NOTES.length));
});

test('a slice of the window leads to a part of the same note', () => {
  for (const { version, window: cut, parts } of NOTES)
    for (const { to } of cut.of)
      expect(
        parts.map((p) => p.id),
        version,
      ).toContain(to);
});
