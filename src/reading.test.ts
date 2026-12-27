import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from './model';
import { type RawBrief, stackQuestion, toReading } from './reading';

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

test('the question about a stack keeps the words it had, so no answer is asked for again', () => {
  const pr = (n: number, file: ChangedFile) =>
    ({
      n,
      repo: 'web',
      risk: 'medium',
      files: [file],
      raw: { title: 'Cart', additions: file.add, deletions: file.del },
      reading: { summary: 'Sums.', think: 'Fine.' },
    }) as unknown as Pr;
  const code = (add: number, del: number): ChangedFile => ({
    path: 'src/cart.ts',
    status: 'modified',
    add,
    del,
    patch: null,
  });
  const said = (n: number, at: number, size: string) =>
    `<pr number="${n}" position="${at}">\nTitle: Cart\nSize: ${size}\nSummary: Sums.\nOpinion: Fine.\n</pr>`;
  expect(stackQuestion([pr(1, code(800, 0)), pr(2, code(1, 2000))])).toBe(
    `A stack of 2 pull requests in web. The first one is the bottom.\n\n${said(1, 1, '+800 -0, risk medium')}\n${said(2, 2, '+1 -2000, risk high')}`,
  );
});
