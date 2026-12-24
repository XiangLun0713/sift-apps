import { expect, test } from 'bun:test';
import { fillGaps, oldLine, opens, type Range } from './expand';
import { excerpt } from './focus';
import { type Row, toRows } from './patch';

const patch = '@@ -10,2 +10,3 @@ fn a\n ten\n+new\n eleven\n@@ -40,2 +41,2 @@ fn b\n forty\n-old\n+changed';
const text = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`);
const show = (rows: Row[]) =>
  rows.map((r) => ('gap' in r ? `${r.gap}[${r.from}-${r.to}]` : `${r.left?.old ?? ''}|${r.right?.new ?? ''}`));
const fill = (opened: Range[], t: string[] | null = text) =>
  show(fillGaps(toRows(patch), { text: t, opened, old: oldLine(patch), tail: true }));

test('each gap knows what it hides, and the end is unknown until the file is read', () => {
  expect(fill([], null)).toEqual(['fn a[1-9]', '10|10', '|11', '11|12', 'fn b[13-40]', '40|41', '41|42', '[43-null]']);
  expect(fill([]).at(-1)).toBe('[43-60]');
});
test('opened lines carry the right numbers on both sides', () => {
  const rows = fill([
    [8, 9],
    [13, 14],
    [40, 40],
    [43, 43],
  ]);
  expect(rows).toEqual([
    '[1-7]',
    '8|8',
    '9|9',
    '10|10',
    '|11',
    '11|12',
    '12|13',
    '13|14',
    '[15-39]',
    '39|40',
    '40|41',
    '41|42',
    '42|43',
    '[44-60]',
  ]);
});
test('a gap that is fully open is gone', () => {
  expect(fill([[1, 60]]).filter((r) => r.includes('['))).toEqual([]);
  expect(
    show(fillGaps(toRows('@@ -1,1 +1,2 @@\n a\n+b'), { text: ['a', 'b'], opened: [], old: (n) => n, tail: true })),
  ).toEqual(['1|1', '|2']);
});
test('opening the short view shows a hidden change as a change', () => {
  const p = `@@ -1,40 +1,40 @@\n${Array.from({ length: 40 }, (_, i) => (i === 29 ? '-gone\n+here' : ` l${i + 1}`)).join('\n')}`;
  const base = excerpt(toRows(p), [{ id: 'x', path: '', line: 5, lines: 1, why: '', from: 0, to: 0 }]);
  const rows = fillGaps(base, { all: toRows(p), text, opened: [[30, 30]], old: oldLine(p), tail: true });
  const row = rows.find((r) => !('gap' in r) && r.right?.new === 30);
  expect(row && !('gap' in row) && [row.left!.type, row.right!.type, row.extra]).toEqual(['-', '+', undefined]);
});
test('arrows open twenty lines from their own side', () => {
  expect([opens(13, 40, 'down'), opens(13, 40, 'up'), opens(13, 40, 'all'), opens(1, 9, 'up')]).toEqual([
    [13, 32],
    [21, 40],
    [13, 40],
    [1, 9],
  ]);
});
