import { expect, test } from 'bun:test';
import { isOpen, OPEN_AT_FIRST, rowIds, sections } from '../List';
import { type ChangedFile, link, type Pr, type RawPr, toItems, toPr } from '../model';
import { RULES } from '../risk';
import { time, touches } from './glance';
import { unblocks } from './unblocks';

const file = (path: string, add = 10): ChangedFile => ({ path, status: 'modified', add, del: 0, patch: '' });
const pr = (n: number, base = 'main', files: ChangedFile[] | null = [file('src/a.ts')], by = 'kim'): Pr =>
  toPr(
    {
      repository: { name: 'web', owner: { login: 'acme' } },
      number: n,
      title: `Change ${n}`,
      createdAt: `2026-01-${String(n).padStart(2, '0')}T00:00:00Z`,
      updatedAt: '2026-02-01T00:00:00Z',
      author: { login: by },
      additions: 5,
      deletions: 1,
      baseRefName: base,
      headRefName: `b${n}`,
      headRefOid: `o${n}`,
      viewerLatestReview: null,
      reviewRequests: { nodes: [{ requestedReviewer: { login: 'robin' } }] },
      latestReviews: { nodes: [] },
      commits: { nodes: [] },
      reviewThreads: { nodes: [] },
    } as unknown as RawPr,
    'robin',
    files,
    RULES,
  );
const says = (...paths: [string, number?][]) =>
  touches([
    pr(
      1,
      'main',
      paths.map(([p, n]) => file(p, n)),
    ),
  ]);

test('a row says what a PR touches, by the folder with most of its code', () => {
  expect(says(['src/orders/list.ts', 40], ['src/cart/a.ts', 5], ['docs/a.md', 900])).toBe('orders and 1 more');
  expect(says(['packages/date/src/day.ts'])).toBe('date');
  expect(says(['src/small.ts'])).toBe('small.ts');
  expect(says(['docs/a.md'], ['src/a.test.ts'])).toBe('docs, tests');
});
test('the reasons for high risk come before folders, and the size is not one of them', () => {
  expect(says(['src/auth/token.ts'], ['src/orders/list.ts', 90])).toBe('Sign-in and permissions');
  expect(says(['src/orders/list.ts', 900])).toBe('orders');
});
test('nothing is claimed before the files are known, and a stack adds up its minutes', () => {
  expect(touches([pr(1, 'main', null)])).toBe('');
  const [stack] = toItems(link([pr(1), pr(2, 'b1')]));
  const [one] = toItems([pr(1)]);
  expect(time(stack!)).toBe(2 * time(one!));
});

test('what waits on a PR is its stack and your own PRs on top, also further up', () => {
  const items = toItems(link([pr(1), pr(2, 'b1'), pr(3), pr(4)]));
  const mine = [
    pr(5, 'b3', [], 'robin'),
    pr(6, 'b5', [], 'robin'),
    pr(7, 'b2', [], 'robin'),
    pr(8, 'main', [], 'robin'),
  ];
  expect(unblocks(items, mine)).toEqual({ 'acme/web#1': 2, 'acme/web#3': 2, 'acme/web#4': 0 });
});
test('branches of yours that point at each other do not hang', () => {
  expect(unblocks(toItems([pr(1)]), [pr(5, 'b6'), pr(6, 'b5')])).toEqual({ 'acme/web#1': 0 });
});

test('PRs that unblock others come first, once, and only in that sort', () => {
  const items = toItems(link([pr(1), pr(2), pr(3)]));
  const known = { unblocks: { 'acme/web#3': 1, 'acme/web#2': 2 } };
  const ids = (sort: 'unblocks' | 'suggested', flat = false) =>
    sections('queue', items, sort, flat, known).map((s) => [s.name, ...s.items.map((i) => i.prs[0]!.n)]);
  expect(ids('unblocks')).toEqual([
    ['Unblocks others', 2, 3],
    ['Needs a proper read', 1],
  ]);
  expect(ids('suggested')).toEqual([['Needs a proper read', 1, 2, 3]]);
  expect(ids('unblocks', true)).toEqual([[null, 2, 3, 1]]);
});
test('the first group starts open, also with folds saved before it existed, and can be folded', () => {
  const list = sections('queue', toItems([pr(1)]), 'unblocks', false, { unblocks: { 'acme/web#1': 1 } });
  expect(isOpen(list[0]!, OPEN_AT_FIRST)).toBe(true);
  expect(rowIds(list, [...OPEN_AT_FIRST, 'unblocks'], null)).toEqual([]);
});
