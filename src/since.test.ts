import { expect, test } from 'bun:test';
import type { ChangedFile, RawPr } from './model';
import { markOf } from './patch';
import { compare, moved, reviewedAt, sinceRows, toSince } from './since';

const show = (before: string, now: string, keep: number[] = []) =>
  sinceRows(compare(before, now)!, keep).map((r) =>
    'gap' in r ? '…' : `${r.left?.text ?? ''}${r.left?.type ?? ''}|${r.right?.type ?? ''}${r.right?.text ?? ''}`,
  );

test('a merge from the base branch moves lines but changes nothing', () => {
  const before = '@@ -1,3 +1,4 @@\n a\n+mine\n b\n c';
  const now = '@@ -40,3 +60,4 @@ fn\n other\n+mine\n b\n changed by main';
  expect(moved(compare(before, now)!)).toBe(false);
});
test('an edit to a line you reviewed shows what you saw beside what it is now', () => {
  const rows = sinceRows(
    compare('@@ -1,2 +1,3 @@\n a\n+const x = 1\n b', '@@ -1,2 +1,3 @@\n a\n+const x = 2\n b')!,
    [],
  );
  const row = rows.find((r) => !('gap' in r) && r.left?.type === '-');
  if (!row || 'gap' in row) throw new Error('no change found');
  expect([row.left!.text, row.right!.text, row.left!.old, row.right!.new]).toEqual([
    'const x = 1',
    'const x = 2',
    2,
    2,
  ]);
  expect(markOf(row.right!)).toBeDefined();
});
test('lines added, taken back and restored', () => {
  expect(show('@@ -1,1 +1,2 @@\n a\n+one', '@@ -1,1 +1,3 @@\n a\n+one\n+two')).toEqual([
    '…',
    'a | a',
    'one | one',
    '|+two',
  ]);
  expect(show('@@ -1,1 +1,3 @@\n a\n+one\n+two', '@@ -1,1 +1,2 @@\n a\n+one')).toEqual([
    '…',
    'a | a',
    'one | one',
    'two-|',
  ]);
  expect(show('@@ -1,3 +1,3 @@\n a\n-old\n b\n+n', '@@ -1,3 +1,4 @@\n a\n old\n b\n+n')).toEqual([
    '…',
    'a | a',
    '|+old',
    'b | b',
    'n | n',
  ]);
});
test('a line of the base that the author removes later is a removal', () => {
  expect(show('@@ -1,3 +1,4 @@\n a\n+n\n b\n c', '@@ -1,3 +1,3 @@\n a\n+n\n-b\n c')).toEqual([
    '…',
    'a | a',
    'n | n',
    'b-|',
    'c | c',
  ]);
});
test('far lines are cut, but lines with a thread stay', () => {
  const body = Array.from({ length: 30 }, (_, i) => `+l${i + 1}`);
  const before = `@@ -0,0 +1,30 @@\n${body.join('\n')}`;
  const now = before.replace('+l3\n', '+L3\n');
  expect(show(before, now)).toHaveLength(7);
  expect(show(before, now, [20])).toContain('l20 | l20');
});
test('a new second hunk starts after a gap', () => {
  const before = '@@ -1,1 +1,2 @@\n a\n+one';
  expect(show(before, `${before}\n@@ -90,1 +91,2 @@\n z\n+two`)).toEqual(['…', 'z | z', '|+two']);
});

const f = (path: string, patch: string | null, status = 'modified'): ChangedFile => ({
  path,
  status,
  add: 1,
  del: 0,
  patch,
});
test('sorts the files', () => {
  const p = '@@ -0,0 +1,1 @@\n+a';
  const s = toSince(
    [f('same', p), f('edited', p), f('gone', p), f('moved', null, 'renamed'), f('image', null)],
    [f('same', p), f('edited', `${p}\n+b`), f('new', p), f('moved', null, 'renamed'), f('image', null)],
  );
  expect([...s.files.keys()]).toEqual(['edited', 'new', 'image']);
  expect(s.files.get('new')).toBe('whole');
  expect(s.gone).toEqual(['gone']);
});
test('only for a PR of someone else that was pushed to after your review', () => {
  const r = (oid: string, author = 'them') =>
    ({ headRefOid: 'b', author: { login: author }, viewerLatestReview: { commit: { oid } } }) as unknown as RawPr;
  expect([reviewedAt(r('a'), 'me'), reviewedAt(r('b'), 'me'), reviewedAt(r('a', 'me'), 'me')]).toEqual([
    'a',
    null,
    null,
  ]);
});
