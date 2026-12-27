import { expect, test } from 'bun:test';
import { link, type RawPr, toPr } from '../model';
import { RULES } from '../risk';
import { agentOf, late, moveOf } from './move';
import { digest, nudge } from './words';

const NOW = Date.parse('2026-01-10T09:00:00Z');
const by = (login: string, state: string) => ({ author: { login, __typename: 'User' }, state });
const ask = (...who: string[]) => ({ nodes: who.map((login) => ({ requestedReviewer: { login } })) });
const checks = (state: string) => ({ nodes: [{ commit: { statusCheckRollup: { state } } }] });
const thread = (...who: string[]) => ({
  nodes: [
    { isResolved: false, comments: { nodes: who.map((login) => ({ author: { login, __typename: 'User' } })) } },
  ] as unknown as RawPr['reviewThreads']['nodes'],
});
const requested = (who: string, day: number) => ({
  __typename: 'ReviewRequestedEvent',
  createdAt: `2026-01-0${day}T09:00:00Z`,
  requestedReviewer: { login: who },
});
const raw = (over: Partial<RawPr> = {}, n = 1) =>
  ({
    repository: { name: 'web', owner: { login: 'acme' } },
    number: n,
    title: `Change ${n}`,
    url: `https://github.com/acme/web/pull/${n}`,
    author: { login: 'robin' },
    additions: 5,
    deletions: 1,
    baseRefName: 'main',
    headRefName: `b${n}`,
    headRefOid: 'new',
    mergeable: 'MERGEABLE',
    reviewDecision: 'REVIEW_REQUIRED',
    viewerLatestReview: null,
    reviewRequests: ask(),
    latestReviews: { nodes: [] },
    commits: checks('SUCCESS'),
    reviewThreads: { nodes: [] },
    ...over,
  }) as RawPr;
const pr = (over: Partial<RawPr> = {}, n = 1) => toPr(raw(over, n), 'robin', null, RULES);
const move = (over: Partial<RawPr>) => {
  const { group, step } = moveOf(pr(over));
  return `${group}: ${step}`;
};
const APPROVED = { reviewDecision: 'APPROVED', latestReviews: { nodes: [by('kim', 'APPROVED')] } };

test('what only you can do comes first', () => {
  expect(move({ ...APPROVED, mergeable: 'CONFLICTING' })).toBe('you: Resolve the conflicts with main');
  expect(move({ ...APPROVED, commits: checks('FAILURE') })).toBe('you: Fix the failed checks');
  expect(move({ latestReviews: { nodes: [by('kim', 'CHANGES_REQUESTED')] } })).toBe(
    'you: Make the changes kim asked for',
  );
  expect(move({ isDraft: true })).toBe('you: Mark it ready for review');
  expect(move({})).toBe('you: Ask someone to review it');
  expect(move({ latestReviews: { nodes: [by('kim', 'COMMENTED')] } })).toBe('you: Ask kim to look again');
});
test('a thread is your move until you have answered it', () => {
  expect(move({ ...APPROVED, reviewThreads: thread('kim') })).toBe('you: Reply to kim');
  expect(move({ ...APPROVED, reviewThreads: thread('kim', 'robin') })).toBe('ready: Merge it');
});
test('a reviewer has it while they are asked, also again after they wanted changes', () => {
  expect(move({ reviewRequests: ask('kim', 'lee') })).toBe('reviewer: Waiting for kim and lee');
  expect(move({ reviewRequests: ask('kim'), latestReviews: { nodes: [by('kim', 'CHANGES_REQUESTED')] } })).toBe(
    'reviewer: Waiting for kim',
  );
  expect(move({ reviewRequests: ask('kim'), commits: checks('PENDING') })).toBe('reviewer: Waiting for kim');
});
test('an approved PR is ready only when nothing else is left', () => {
  expect(move(APPROVED)).toBe('ready: Merge it');
  expect(move({ ...APPROVED, reviewDecision: null })).toBe('ready: Merge it');
  expect(move({ ...APPROVED, commits: checks('PENDING') })).toBe('wait: Checks are running');
  expect(move({ ...APPROVED, isInMergeQueue: true })).toBe('wait: In the merge queue');
  expect(move({ ...APPROVED, autoMergeRequest: { enabledAt: '' } })).toBe('wait: GitHub merges it when ready');
  const [, top] = link([pr(APPROVED), pr({ ...APPROVED, baseRefName: 'b1' }, 2)]);
  expect(moveOf(top!)).toEqual({ group: 'wait', step: 'Merge #1 first' });
});
test("on an agent's PR your part is the review", () => {
  const bot = { author: { login: 'helper', __typename: 'Bot' } };
  const said = (state: string, oid = 'new') => ({ viewerLatestReview: { state, submittedAt: '', commit: { oid } } });
  expect(move({ ...bot, commits: checks('FAILURE') })).toBe('you: Look at it first');
  expect(move({ ...bot, ...said('CHANGES_REQUESTED') })).toBe('wait: helper has changes to make');
  expect(move({ ...bot, ...said('CHANGES_REQUESTED', 'old') })).toBe('you: Look at what changed');
  expect(move({ ...bot, ...APPROVED, ...said('APPROVED') })).toBe('ready: Merge it on GitHub');
  expect(move({ ...bot, ...said('APPROVED') })).toBe('reviewer: Needs another review');
});
test('an agent is known by its account or its branch', () => {
  expect(agentOf(raw({ author: { login: 'helper', __typename: 'Bot' } }))).toBe('helper');
  expect(agentOf(raw({ headRefName: 'claude/fix-table' }))).toBe('Claude');
  expect(agentOf(raw())).toBe(null);
});

test('a reviewer is late a day after they were last asked, and never while it was a draft', () => {
  const slow = (...nodes: NonNullable<RawPr['timelineItems']>['nodes']) =>
    late(raw({ reviewRequests: ask('kim'), timelineItems: { nodes } }), NOW).map((w) => w.who);
  expect(slow(requested('kim', 9))).toEqual(['kim']);
  expect(slow(requested('kim', 2), { ...requested('kim', 9), createdAt: '2026-01-09T10:00:00Z' })).toEqual([]);
  expect(slow(requested('kim', 2), { __typename: 'ReadyForReviewEvent', createdAt: '2026-01-10T08:00:00Z' })).toEqual(
    [],
  );
  expect(slow(requested('lee', 2))).toEqual([]);
  expect(late(raw({ reviewRequests: ask('kim') }), NOW)).toEqual([]);
});
test('a nudge names only who is late, and calls a team by its full name on GitHub', () => {
  const team = { requestedReviewer: { slug: 'design' } };
  const p = pr({
    reviewRequests: { nodes: [...ask('kim', 'lee').nodes, team] },
    timelineItems: { nodes: [requested('kim', 7), { ...requested('', 8), ...team }] },
  });
  expect(nudge(p, NOW, true)).toStartWith('Hi @kim @acme/design, this is waiting for your review.');
  expect(nudge(p, NOW, false)).toStartWith('Hi kim and design, web #1 is waiting');
  expect(nudge(p, NOW, false)).toEndWith('https://github.com/acme/web/pull/1');
});
test('the digest holds the three that hold up the most, and nothing that is not late', () => {
  const waiting = (n: number, day: number, base = 'main') =>
    pr({ reviewRequests: ask('kim'), timelineItems: { nodes: [requested('kim', day)] }, baseRefName: base }, n);
  const all = link([waiting(1, 5), waiting(2, 6), waiting(3, 7), waiting(4, 8), pr({ baseRefName: 'b4' }, 5)]);
  const text = digest(all, NOW);
  expect([...text.matchAll(/web #(\d)/g)].map((m) => m[1])).toEqual(['4', '1', '2']);
  expect(text).toContain('Waiting 5 days.');
  expect(digest([pr()], NOW)).toBe('');
});
