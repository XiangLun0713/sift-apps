import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { type Files, targetOf, toLaid } from './rows';
import { tiesOf, tieWords } from './ties';
import { toWhole } from './whole';

const file = (path: string, patch: string, status = 'modified'): ChangedFile => ({
  path,
  status,
  add: patch.split('\n').filter((l) => l[0] === '+').length,
  del: patch.split('\n').filter((l) => l[0] === '-').length,
  patch,
});
/** The second layer changes a line of the first again, and adds one far away. */
const FILES: Files = [
  [file('a.ts', '@@ -10,2 +10,5 @@\n a\n+one\n+two\n+three\n b')],
  [file('a.ts', '@@ -1,1 +1,2 @@\n top\n+new\n@@ -10,5 +11,5 @@\n a\n one\n-two\n+TWO\n three\n b')],
];
const whole = (files: Files) => toWhole(files.map((f) => ({ files: f, names: {} })));
const lay = (files: Files) => toLaid(whole(files), files);

test('a seam is a place of both layers, and every changed line of each PR is on some row', () => {
  const laid = lay(FILES);
  expect(laid.stops.map((s) => [s.seam, s.layers])).toEqual([
    [false, [1]],
    [false, [0]],
    [true, [0, 1]],
    [false, [0]],
  ]);
  const all = [...laid.on.values()].flat().map((s) => `${s.layer} ${s.name}`);
  expect([...new Set(all)].sort()).toEqual([
    '0 RIGHT11',
    '0 RIGHT12',
    '0 RIGHT13',
    '1 LEFT12',
    '1 RIGHT13',
    '1 RIGHT2',
  ]);
});

test('a comment goes to the PR that wrote the line, with the number it has there', () => {
  const [piece] = whole(FILES).files[0]!.pieces;
  const at = (a: number, b = a, side: 'LEFT' | 'RIGHT' = 'RIGHT') => targetOf(piece!, FILES, side, a, b);
  expect(at(12)).toEqual({ layer: 0, path: 'a.ts', side: 'RIGHT', from: 11, line: 11 });
  expect(at(2)).toEqual({ layer: 1, path: 'a.ts', side: 'RIGHT', from: 2, line: 2 });
  // Several lines go to the highest PR among them, because only there all of them exist.
  expect(at(14, 12)).toEqual({ layer: 1, path: 'a.ts', side: 'RIGHT', from: 12, line: 14 });
  expect(at(900)).toBeNull();
});

test('lines that the higher PR does not show are left out of a comment, never given a wrong number', () => {
  const files: Files = [
    [file('a.ts', '@@ -1,1 +1,4 @@\n a\n+one\n+two\n+three')],
    [file('a.ts', '@@ -4,1 +4,2 @@\n three\n+four')],
  ];
  const [piece] = whole(files).files[0]!.pieces;
  expect(targetOf(piece!, files, 'RIGHT', 2, 5)).toEqual({ layer: 1, path: 'a.ts', side: 'RIGHT', from: 4, line: 5 });
});

test('a comment never goes from one part of a patch to the next, which GitHub refuses', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `l${i}`);
  const files: Files = [
    [file('a.ts', `@@ -10,2 +10,12 @@\n a\n${ten.map((l) => `+${l}`).join('\n')}\n b`)],
    [file('a.ts', '@@ -10,2 +10,3 @@\n a\n+top\n l0\n@@ -20,2 +21,3 @@\n l9\n+end\n b')],
  ];
  const [piece] = whole(files).files[0]!.pieces;
  expect(targetOf(piece!, files, 'RIGHT', 11, 22)).toEqual({
    layer: 1,
    path: 'a.ts',
    side: 'RIGHT',
    from: 11,
    line: 12,
  });
});

test('each line of a seam is seen by itself', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `l${i}`);
  const files: Files = [
    [file('a.ts', `@@ -0,0 +1,40 @@\n${lines.map((l) => `+${l}`).join('\n')}`, 'added')],
    [file('a.ts', `@@ -1,40 +1,1 @@\n${lines.map((l) => `-${l}`).join('\n')}\n+new`)],
  ];
  const laid = lay(files);
  expect(laid.stops[0]).toMatchObject({ seam: true, layers: [0, 1] });
  expect(Math.max(...[...laid.on.values()].map((s) => s.length))).toBe(2);
});

test('a lower PR is tied to the one that changes its lines again, and not the other way round', () => {
  const ties = tiesOf(whole(FILES));
  expect([...ties].map(([low, by]) => [low, [...by]])).toEqual([[0, [[1, 1]]]]);
  const bracket: Files = [[file('a.ts', '@@ -1,1 +1,3 @@\n a\n+}\n+')], [file('a.ts', '@@ -1,3 +1,1 @@\n a\n-}\n-')]];
  expect(tiesOf(whole(bracket)).size).toBe(0);
  // Also when nothing of it is left in the end.
  const back: Files = [
    [file('a.ts', '@@ -1,2 +1,1 @@\n a\n-check();')],
    [file('a.ts', '@@ -1,1 +1,2 @@\n a\n+check();')],
  ];
  expect(tiesOf(whole(back)).get(0)?.get(1)).toBe(1);
  expect(tieWords([33])).toBe('Fine only together with #33, which changes this code again.');
  expect(tieWords([32, 33, 34])).toBe('Fine only together with #32, #33 and #34, which change this code again.');
});
