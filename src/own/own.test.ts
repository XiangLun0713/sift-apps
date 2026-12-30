import { expect, test } from 'bun:test';
import { fromAddress } from '../links/address';
import { link, type RawPr, toPr } from '../model';
import { RULES } from '../risk';
import { agentOf, late, moveOf } from './move';
import { above, stepOf } from './step';
import { digest, forChat, lineLink, nudge } from './words';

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
  expect(moveOf(top!)).toEqual({ group: 'wait', step: 'Merge #1 first', does: 'below' });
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
test('a nudge asks only who is late, for one small thing, and calls a team by its full name on GitHub', async () => {
  const team = { requestedReviewer: { slug: 'design' } };
  const files = [{ path: 'src/a.ts', status: 'modified', add: 1, del: 0, patch: '@@ -1 +1,2 @@\n a\n+b' }];
  const p = {
    ...pr({
      reviewRequests: { nodes: [...ask('kim', 'lee').nodes, team] },
      timelineItems: { nodes: [requested('kim', 7), { ...requested('', 8), ...team }] },
    }),
    files,
  };
  const link = await lineLink(p, 'src/a.ts', 2);
  expect(link).toMatch(
    /^\[src\/a\.ts, line 2\]\(https:\/\/github\.com\/acme\/web\/pull\/1\/files#diff-[0-9a-f]{64}R2\)$/,
  );
  // Sift itself opens such a link at the line.
  expect(fromAddress(/\((.+)\)/.exec(link)![1]!)?.spot).toMatchObject({ kind: 'file', line: 2, side: 'RIGHT' });
  const text = nudge(p, NOW, 2, link);
  expect(text).toStartWith('Hi @kim @acme/design, could you take a first look at this? It is only 1 changed line.');
  expect(text).toEndWith('2 more pull requests wait on it.');
  expect(forChat(p, text)).toContain('A good place to start is src/a.ts, line 2. 2 more');
  expect(forChat(p, text)).toEndWith('https://github.com/acme/web/pull/1');
  expect(forChat(p, ' ')).toBe('');
});
test('a nudge says how little there is to read when most lines only moved', () => {
  const block = Array.from({ length: 30 }, (_, i) => `const value${i} = compute(${i}, 'number ${i}');`);
  const patch = `@@ -1,31 +1,2 @@\n top\n${block.map((l) => `-${l}`).join('\n')}\n+import './b';`;
  const files = [
    { path: 'src/a.ts', status: 'modified', add: 1, del: 30, patch },
    {
      path: 'src/b.ts',
      status: 'added',
      add: 30,
      del: 0,
      patch: `@@ -0,0 +1,30 @@\n${block.map((l) => `+${l}`).join('\n')}`,
    },
  ];
  expect(nudge({ ...pr(), files }, NOW, 0)).toContain('Of 61 changed lines, only 1 need');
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

const DAY = 864e5;
const asks = (day: number, over: Partial<RawPr> = {}, n = 1) =>
  pr({ reviewRequests: ask('kim'), timelineItems: { nodes: [requested('kim', day)] }, ...over }, n);
test('one that waits gets a nudge after a day, then a day of rest, and then someone else', () => {
  const p = asks(7);
  expect(stepOf(asks(9, { timelineItems: { nodes: [] } }), [], NOW, {})).toEqual({ says: 'Waiting for kim' });
  expect(stepOf(p, [], NOW, {})).toEqual({
    says: 'Waiting for kim, 3 days without a first look',
    does: 'nudge',
    name: 'Nudge kim',
  });
  expect(stepOf(p, [], NOW, { [p.key]: NOW - DAY / 2 })).toEqual({ says: 'Nudged today. Waiting for kim' });
  expect(stepOf(p, [], NOW, { [p.key]: NOW - DAY })).toMatchObject({ does: 'ask', name: 'Ask someone else' });
  // Kim was asked again after that nudge.
  expect(stepOf(p, [], NOW, { [p.key]: NOW - 5 * DAY })).toMatchObject({ does: 'nudge' });
  const seen = asks(7, { latestReviews: { nodes: [by('kim', 'COMMENTED')] } });
  expect(stepOf(seen, [], NOW, {}).says).toBe('Waiting for kim, 3 days');
});
test('in a stack the lowest one that waits comes first', () => {
  const all = link([asks(7), asks(7, { baseRefName: 'b1' }, 2), asks(7, { baseRefName: 'b2' }, 3)]);
  expect(stepOf(all[2]!, all, NOW, {})).toMatchObject({ does: 'below', to: 'acme/web#1', name: 'Go to #1' });
  expect(stepOf(all[0]!, all, NOW, {})).toMatchObject({ does: 'nudge' });
  // Nothing to do above while the lowest one rests.
  expect(stepOf(all[2]!, all, NOW, { [all[0]!.key]: NOW - 1 }).does).toBeUndefined();
  expect(above(all[0]!, all)).toBe(2);
  const round = link([asks(7, { baseRefName: 'b2' }), asks(7, { baseRefName: 'b1' }, 2)]);
  expect(stepOf(round[0]!, round, NOW, {}).to).toBe('acme/web#2');
});
test('only what is ready to merge has Merge as its step', () => {
  const does = (over: Partial<RawPr>) => stepOf(pr(over), [], NOW, {}).does;
  expect(does(APPROVED)).toBe('merge');
  expect(does({ ...APPROVED, commits: checks('FAILURE') })).toBe('log');
  expect(does({ ...APPROVED, mergeable: 'CONFLICTING' })).toBe('fix');
  expect(does({ reviewRequests: ask('kim') })).toBeUndefined();
  expect(does({ ...APPROVED, isInMergeQueue: true })).toBeUndefined();
});
