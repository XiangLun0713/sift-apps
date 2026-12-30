import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { lay } from '../quiet/lay';
import type { Stop } from '../reading';
import { oddOnes } from './odd';
import { unaskedIn } from './unasked';
import { covers, toQuestion } from './useOdd';

const file = (path: string, lines: string[]): ChangedFile => ({
  path,
  status: 'modified',
  add: lines.filter((l) => l[0] === '+').length,
  del: lines.filter((l) => l[0] === '-').length,
  patch: ['@@ -1,9 +1,9 @@', ...lines].join('\n'),
});
const stop = (path: string, line: number, lines = 1): Stop => ({ id: 'a', path, line, lines, why: 'Why?' });
const found = (files: ChangedFile[], ...stops: Stop[]) => {
  lay(files);
  const { pieces, lines, of } = unaskedIn(files, stops, null);
  return [`${lines} of ${of}`, ...pieces.map((p) => `${p.path}:${p.line} ${p.text}`)];
};

test('the lines of a question are left out, and the rest of the code is named by what it makes', () => {
  const a = file('a.ts', [
    "+import { b } from './b';",
    '+const one = b(1);',
    '+',
    '+export function two() {',
    '+  go();',
    '+}',
  ]);
  expect(found([a], stop('a.ts', 2))).toEqual(['2 of 3', 'a.ts:4 export function two() {']);
  expect(found([a], stop('a.ts', 2, 4))).toEqual(['0 of 3']);
});

test('taken away code counts, and tests, documents and generated files do not', () => {
  const files = [
    file('a.ts', [' go();', '-check(user);', ' leave();']),
    ...['a.test.ts', 'docs/a.md', 'bun.lock'].map((p) => file(p, ['+const one = 1;'])),
  ];
  expect(found(files, stop('b.ts', 1))).toEqual(['1 of 1', 'a.ts:2 check(user);']);
});

test('the largest piece comes first, and unchanged code between two makes two of them', () => {
  const lines = ['+const one = 1;', ' a();', ' b();', ' c();', '+const two = 2;', '+const three = 3;'];
  expect(found([file('a.ts', lines)], stop('b.ts', 1))).toEqual([
    '3 of 3',
    'a.ts:5 const two = 2;',
    'a.ts:1 const one = 1;',
  ]);
});

test('a rule keeps quiet about what Claude asks on the same lines, and only about that', () => {
  const [odd] = oddOnes([file('src/r.ts', [" app.get('/a/b', requireRole('x'), show);", "+app.get('/a/c', show);"])]);
  const ruled = toQuestion(odd!);
  const q = { path: 'src/r.ts', line: 2, lines: 1, question: '', why: 'The one above has requireRole.', comment: '' };
  expect(covers(q, ruled)).toBe(true);
  expect(covers({ ...q, why: 'It is slow.' }, ruled)).toBe(false);
  expect(covers({ ...q, line: 40 }, ruled)).toBe(false);
});
