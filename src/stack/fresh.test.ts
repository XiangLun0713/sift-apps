import { expect, test } from 'bun:test';
import type { ChangedFile, RawPr } from '../model';
import { toSince } from '../since';
import { isBehind, readBefore, toLights, youSaid } from './fresh';
import { toLaid } from './rows';
import { toWhole } from './whole';

const pr = (over: object = {}) =>
  ({
    number: 1,
    repository: { name: 'web', owner: { login: 'acme' } },
    headRefOid: 'new',
    updatedAt: '2026-01-02',
    ...over,
  }) as unknown as RawPr;
const file = (patch: string, path = 'src/a.ts'): ChangedFile =>
  ({ path, status: 'added', add: 1, del: 0, patch }) as ChangedFile;
const lay = (files: ChangedFile[]) => toLaid(toWhole([{ files, names: {} }]), [files]);
const none = () => '';

test('what you reviewed as it is has nothing new, and what you never saw is all new', () => {
  const now = lay([file('@@ -0,0 +1,1 @@\n+one')]);
  expect(toLights(now, ['nothing'], none)).toHaveLength(1);
  expect(toLights(now, ['all'], none)).toEqual([]);
  const at = (oid: string) => pr({ viewerLatestReview: { state: 'COMMENTED', commit: { oid } } });
  expect(readBefore(at('new'), null, undefined)).toBe('all');
  expect(readBefore(at('old'), null, undefined)).toBe('nothing');
  expect(readBefore(pr(), null, 'Approved')).toBe('all');
});

test('after a push only the place with new lines is left', () => {
  const past = [file('@@ -0,0 +1,3 @@\n+one\n+two\n+three'), file('@@ -0,0 +1,1 @@\n+x', 'src/b.ts')];
  const files = [file('@@ -0,0 +1,3 @@\n+one\n+two\n+three'), file('@@ -0,0 +1,1 @@\n+y', 'src/b.ts')];
  const lights = toLights(lay(files), [toSince(past, files)], none);
  expect(lights.map((l) => l.at[0]!.path)).toEqual(['src/b.ts']);
});

test('critical code comes before the rest, and generated files are no place to stop', () => {
  const files = ['src/a.ts', 'src/b.ts', 'bun.lock'].map((p) => file('@@ -0,0 +1,1 @@\n+x', p));
  const lights = toLights(lay(files), ['nothing'], (s) => (s.at[0]!.path === 'src/b.ts' ? 'Money' : ''));
  expect(lights.map((l) => l.at[0]!.path)).toEqual(['src/b.ts', 'src/a.ts']);
});

test('an approval of older code is no answer to this one', () => {
  const last = (oid: string) => pr({ viewerLatestReview: { state: 'APPROVED', commit: { oid } } });
  expect(youSaid(last('new'), undefined)).toBe('Approved');
  expect(youSaid(last('old'), undefined)).toBe('');
});

test('newer code in your lists counts, and older code there does not', () => {
  expect(isBehind(pr(), [pr({ headRefOid: 'newer', updatedAt: '2026-01-03' })])).toBe(true);
  expect(isBehind(pr(), [pr({ headRefOid: 'older', updatedAt: '2026-01-01' })])).toBe(false);
  expect(isBehind(pr(), [pr()])).toBe(false);
  expect(isBehind(pr(), [pr({ number: 2, headRefOid: 'newer' })])).toBe(false);
});
