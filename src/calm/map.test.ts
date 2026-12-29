import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import type { Stop } from '../reading';
import { linesOf, mapOf } from './map';

const file = (path: string, lines: number): ChangedFile => ({
  path,
  status: 'modified',
  add: lines,
  del: 0,
  patch: `@@ -1,1 +1,${lines + 1} @@\n const a = 1;\n${Array.from({ length: lines }, (_, i) => `+  row ${i + 1}`).join('\n')}`,
});
const stop = (path: string, line: number, lines = 1) => ({ id: 'x', path, line, lines, why: '' }) satisfies Stop;

test('the map has what stands around the lit lines, also from other files, and never the lit lines', () => {
  const lines = linesOf([file('a.ts', 3), file('b.ts', 20), file('c.ts', 2)]);
  expect(lines[1]).toMatchObject({ tone: 'plus', in: 2, wide: 5 });
  const { before, after } = mapOf(lines, { id: 'x', path: 'b.ts', stop: stop('b.ts', 10) });
  expect(before.filter((b) => b.path === 'a.ts')).toHaveLength(4);
  expect(before.at(-1)).toMatchObject({ path: 'b.ts', line: 6 });
  expect(after[0]).toMatchObject({ path: 'b.ts', line: 14 });
  expect(after.at(-1)!.path).toBe('c.ts');
});

test('a very large PR draws only the nearest bars', () => {
  const lines = linesOf([file('a.ts', 5000)]);
  const { before, after } = mapOf(lines, { id: 'x', path: 'a.ts', stop: stop('a.ts', 2500) });
  expect([before.length, after.length]).toEqual([24, 24]);
});

test('without a line the whole file is lit', () => {
  const lines = linesOf([file('a.ts', 3), file('b.ts', 3)]);
  const { before, after } = mapOf(lines, { id: 'x', path: 'a.ts' });
  expect(before).toEqual([]);
  expect(after.every((b) => b.path === 'b.ts')).toBe(true);
});
