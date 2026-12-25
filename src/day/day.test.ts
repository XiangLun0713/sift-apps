import { expect, test } from 'bun:test';
import { fill, within } from '../focus';
import { sortsOf } from '../groups';
import { isOpen, OPEN_AT_FIRST, rowIds, sections } from '../List';
import { type ChangedFile, link, type Pr, type RawPr, toItems, toPr } from '../model';
import { RULES } from '../risk';
import { aboutOf, time, touches } from './glance';
import { left } from './TimeChoice';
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
test('sensitive parts come before folders, and the size and other facts about the risk stay out of the row', () => {
  expect(says(['src/auth/token.ts'], ['src/orders/list.ts', 90])).toBe('Sign-in and permissions');
  expect(says(['src/orders/list.ts', 900])).toBe('orders');
  expect(says(['src/orders/rates.json', 900])).toBe('orders');
  const signIn = pr(1, 'main', [file('src/auth/token.ts'), file('bun.lock')]);
  expect(signIn.why).toContain('A lockfile changed, so package code can change with no diff to read');
  expect(touches([signIn])).toBe('Sign-in and permissions');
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

test('the time is filled in the order given, and a stack keeps what the last one in it sits on', () => {
  const items = toItems(link([pr(1), pr(2, 'b1'), pr(3, 'b2'), pr(4)]));
  // Each takes three minutes.
  const set = fill(items, 7, { 'acme/web#1': 'Approved' });
  expect(set).toEqual(['acme/web#2', 'acme/web#3']);
  expect(within(items, set).map((i) => i.prs.map((p) => p.n))).toEqual([[1, 2, 3]]);
  expect(within(items, ['acme/web#1', 'acme/web#4']).map((i) => i.prs.map((p) => p.n))).toEqual([[1], [4]]);
  expect(fill(items, 2, {})).toEqual([]);
});
test('the head counts what is still open, and long times in hours', () => {
  const items = toItems([pr(1), pr(2)]);
  expect(left(items, { 'acme/web#1': 'Approved' }, false)).toEqual({ count: 1, words: 'needs your review, 3 min' });
  expect(left(items, {}, true)).toEqual({ count: 2, words: 'to review, 6 min' });
  expect(left(Array(30).fill(items[0]!), {}, false).words).toBe('need your review, 2 h');
  expect(left([], {}, false)).toEqual({ count: 0, words: 'need your review' });
});
test('what Sift cannot guess is offered only when there are guesses, and puts the least sure first', () => {
  const items = toItems([pr(1), pr(2), pr(3)]);
  const known = { unblocks: {}, sure: { 'acme/web#1': 0.9, 'acme/web#2': 0.55 } };
  const offered = (k: Parameters<typeof sortsOf>[1]) => sortsOf('queue', k).some(([s]) => s === 'unsure');
  expect([offered({ unblocks: {} }), offered(known)]).toEqual([false, true]);
  const [only] = sections('queue', items, 'unsure', false, known);
  expect([only!.name, ...only!.items.map((i) => aboutOf(i, 'unsure', known))]).toEqual([
    'Least sure first',
    '55% sure',
    '90% sure',
    'a.ts',
  ]);
});
