import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from '../model';
import { unseen } from './asked';

const file = (path: string, patch: string | null, add: number): ChangedFile => ({
  path,
  status: 'modified',
  add,
  del: 0,
  patch,
});
const pr = (...files: ChangedFile[]) => ({ files }) as Pr;

test('files without their lines are counted, but not one that was only renamed', () => {
  expect(unseen(pr(file('a.ts', '@@ -1 +1 @@\n+x', 1), file('big.ts', null, 900)))).toBe(1);
  expect(unseen(pr(file('new-name.ts', null, 0)))).toBe(0);
});
