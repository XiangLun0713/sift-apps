import { expect, test } from 'bun:test';
import type { ChangedFile } from './model';
import { type RawBrief, toReading } from './reading';

const files: ChangedFile[] = [
  { path: 'a.ts', status: 'modified', add: 2, del: 1, patch: '@@ -5,2 +9,3 @@\n a\n-b\n+c\n+d' },
  { path: 'bun.lock', status: 'modified', add: 900, del: 0, patch: null },
];
const brief = (read: RawBrief['said']['read']): RawBrief => ({
  said: { summary: '', read, skim: '', think: '', hold: ' ' },
  unread: [{ path: 'bun.lock', why: 'text' }],
});
test('places that are not in the diff are dropped', () => {
  const r = toReading(
    brief([
      { path: 'a.ts', line: 10, lines: 2, why: 'x' },
      { path: 'a.ts', line: 99, lines: 1, why: 'no such line' },
      { path: 'b.ts', line: 1, lines: 1, why: 'no such file' },
    ]),
    files,
  );
  expect(r.places.map((p) => [p.path, p.line])).toEqual([['a.ts', 10]]);
});
test('unread files say how much is missing and whether it is code', () => {
  const r = toReading(brief([]), files);
  expect(r.unread).toEqual([{ path: 'bun.lock', why: 'text', lines: 900, code: false }]);
  expect(r.hold).toBe('');
});
