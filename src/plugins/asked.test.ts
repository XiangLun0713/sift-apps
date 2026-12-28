import { expect, test } from 'bun:test';
import type { ChangedFile, Pr } from '../model';
import { sameVersion, unseen } from './asked';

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

test('a refresh without news is the same version, and a push, a new title or another risk is not', () => {
  const raw = { number: 1, headRefOid: 'a', repository: { name: 'web', owner: { login: 'acme' } } };
  const made = (now: object = {}, head = 'a') =>
    ({ title: 'Sort', author: 'robin', risk: 'low', ...now, raw: { ...raw, headRefOid: head } }) as unknown as Pr;
  expect(sameVersion(made(), made())).toBe(true);
  for (const other of [made({}, 'b'), made({ title: 'Sort again' }), made({ risk: 'high' })])
    expect(sameVersion(made(), other)).toBe(false);
});
