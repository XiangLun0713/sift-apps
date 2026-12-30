import { expect, test } from 'bun:test';
import { sortItems, toItems } from '../groups';
import { link, type RawPr, toPr } from '../model';
import { RULES } from '../risk';
import { firstLooks, TOO_LONG } from './firstLook';

const NOW = Date.parse('2026-01-10T09:00:00Z');
type Over = Partial<RawPr> & { lines?: number; day?: number };
const pr = (n: number, { lines = 1, day = 10, ...over }: Over = {}) =>
  toPr(
    {
      ...{ repository: { name: 'web', owner: { login: 'acme' } }, number: n, title: `Change ${n}`, isDraft: false },
      ...{ author: { login: 'kim' }, additions: lines, deletions: 0, baseRefName: 'main', headRefName: `b${n}` },
      ...{ createdAt: '2026-01-02T09:00:00Z', headRefOid: 'x', mergeable: 'MERGEABLE', reviewDecision: null },
      reviewRequests: { nodes: [{ requestedReviewer: { login: 'robin' } }] },
      ...{ latestReviews: { nodes: [] }, reviewThreads: { nodes: [] }, commits: { nodes: [] } },
      timelineItems: {
        nodes: [
          {
            __typename: 'ReviewRequestedEvent',
            createdAt: `2026-01-${String(day).padStart(2, '0')}T08:00:00Z`,
            requestedReviewer: { login: 'robin' },
          },
        ],
      },
      ...over,
    } as RawPr,
    'robin',
    [{ path: 'src/a.ts', status: 'modified', add: lines, del: 0, patch: '' }],
    RULES,
  );
const review = (login: string, __typename = 'User') => ({
  latestReviews: { nodes: [{ author: { login, __typename }, state: 'COMMENTED' }] },
});

test('what nobody has looked at for days comes before the risk, the longest wait first', () => {
  const items = toItems(link([pr(1, { lines: 900 }), pr(2, { day: 7 }), pr(3, { day: 6 }), pr(4)]));
  const order = (overdue?: Record<string, number>) =>
    sortItems(items, 'suggested', { unblocks: {}, ...(overdue && { overdue }) }).map((i) => i.prs[0]!.n);
  expect(order()).toEqual([1, 2, 3, 4]);
  expect(order(firstLooks(items, NOW, TOO_LONG))).toEqual([3, 2, 1, 4]);
  // A day or two is said, and moves nothing.
  const two = toItems([pr(5, { day: 8 })]);
  expect([firstLooks(two, NOW), firstLooks(two, NOW, TOO_LONG)].map((x) => Object.keys(x).length)).toEqual([1, 0]);
});
test('a bot or the author is not a first look, and one of a person is', () => {
  const waits = (over: Over) => Object.keys(firstLooks(toItems([pr(1, { day: 6, ...over })]), NOW)).length;
  expect(waits({})).toBe(1);
  expect(waits(review('helper', 'Bot'))).toBe(1);
  expect(waits(review('kim'))).toBe(1);
  expect(waits(review('lee'))).toBe(0);
  expect(waits({ viewerLatestReview: { state: 'COMMENTED', submittedAt: '', commit: null } })).toBe(0);
  expect(waits({ isDraft: true })).toBe(0);
  expect(waits({ timelineItems: { nodes: [] } })).toBe(0);
});
