import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from '../model';
import { seenOf, unseen } from './seen';

const file = (path: string, patch: string | null, add = 1): ChangedFile => ({
  path,
  status: 'modified',
  add,
  del: 0,
  patch,
});
const pr = {
  key: 'acme/web#7',
  n: 7,
  title: 'Tidy',
  author: 'kim',
  risk: 'low',
  files: [
    file('a.ts', '@@ -1,2 +1,2 @@\n one\n-two\n+ three\n\\ No newline at end of file'),
    file('big.ts', null, 900),
  ],
} as unknown as Pr;

test('a plugin sees the changed lines and nothing it could act with', () => {
  expect(seenOf(pr)).toEqual({
    id: 7,
    repo: 'acme/web',
    title: 'Tidy',
    by: 'kim',
    risk: 'low',
    files: [
      { path: 'a.ts', added: [' three'], removed: ['two'] },
      { path: 'big.ts', added: [], removed: [] },
    ],
  });
});

test('files without their lines are counted, but not one that was only renamed', () => {
  expect(unseen(pr)).toBe(1);
  expect(unseen({ ...pr, files: [file('new-name.ts', null, 0)] })).toBe(0);
});
