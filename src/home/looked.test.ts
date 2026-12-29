import { expect, test } from 'bun:test';
import { saidWords } from '../calm/MoreFacts';
import type { Item } from '../groups';
import type { Pr, RawPr } from '../model';
import { changedWords, changesOf, firstOf, othersWords, whyWords, yoursWords } from './looked';

const HOUR = 3_600_000;
const LOOKED = Date.parse('2026-01-06T09:00:00Z');
const at = (hours: number) => new Date(LOOKED + hours * HOUR).toISOString();
const pr = (n: number, raw: Partial<RawPr> = {}, over: Partial<Pr> = {}): Pr =>
  ({
    ...{ key: `acme/web#${n}`, n, title: `PR ${n}`, author: 'kim', risk: 'low', why: ['Only docs changed'], lines: 1 },
    ...{ ci: 'passing', own: false, again: false, approvals: 0, answered: [], parent: null, reading: null, files: [] },
    raw: {
      ...{ createdAt: at(-9), updatedAt: at(-9), author: { login: 'kim' }, headRefName: 'feat/a', baseRefName: 'main' },
      ...{ reviewThreads: { nodes: [] }, reviewRequests: { nodes: [] }, latestReviews: { nodes: [] } },
      ...raw,
    },
    ...over,
  }) as unknown as Pr;
const item = (p: Pr, group: Item['group'] = 'read', more: Pr[] = []): Item => ({
  ...{ id: p.key, prs: [p, ...more], risk: p.risk, group },
});
const talk = (...said: [who: string, hours: number, bot?: boolean][]) => ({
  reviewThreads: {
    nodes: [
      {
        ...{ id: 'T', isResolved: false, path: 'a.ts', line: 1 },
        comments: {
          nodes: said.map(([login, h, bot]) => ({
            ...{ author: { login, __typename: bot ? 'Bot' : 'User' }, bodyText: 'x', createdAt: at(h) },
          })),
        },
      },
    ],
  },
});
const list = (...items: Item[]) => [{ id: 'read', name: 'Needs a proper read', items }];

test('it starts with the top of the list, and goes on with the one you left undecided', () => {
  const all = list(item(pr(1)), item(pr(2)), item(pr(3), 'read', [pr(4)]));
  expect(firstOf(all, {}, null)).toMatchObject({ id: 'acme/web#1', on: false });
  expect(firstOf(all, { 'acme/web#1': 'approved' }, 'acme/web#1')).toMatchObject({ id: 'acme/web#2', on: false });
  expect(firstOf(all, {}, 'acme/web#2')).toMatchObject({ id: 'acme/web#2', on: true });
  expect(firstOf(all, {}, 'acme/web#4')).toMatchObject({ id: 'acme/web#4', on: true });
  expect(firstOf(all, {}, 'stack:acme/web#3')).toMatchObject({ id: 'stack:acme/web#3', on: true });
  expect(firstOf([], {}, null)).toBeNull();
});

test('it says why this one, and about how long', () => {
  const words = (group: string, p: Pr) => whyWords({ id: p.key, group, pr: p, on: false });
  expect(words('fast', pr(1))).toBe('The risk is low: only docs changed. About 1 minute.');
  expect(words('reply', pr(1))).toBe('Someone there has replied to you. About 1 minute.');
  expect(words('read', pr(1, {}, { risk: null, why: [] }))).toBe('Its risk is not known yet. About 3 minutes.');
});

test('what changed counts what came after your last look, and never what you wrote yourself', () => {
  const asked = [
    item(pr(1, { createdAt: at(1) })),
    item(pr(2, { updatedAt: at(1) }, { again: true }), 'again'),
    item(pr(3, talk(['robin', -2], ['kim', 1], ['robin', 2]))),
    // Two others who talk to each other, a bot, and one that sleeps.
    item(pr(4, talk(['kim', 1], ['lee', 2]))),
    item(pr(5, talk(['robin', -2], ['ci', 1, true]))),
    item(pr(6, { createdAt: at(1) }), 'later'),
    item(
      pr(7, {
        timelineItems: {
          nodes: [
            { __typename: 'ReviewRequestedEvent', createdAt: at(1), requestedReviewer: { login: 'robin' } },
            { __typename: 'ReviewRequestedEvent', createdAt: at(1), requestedReviewer: { login: 'lee' } },
          ],
        },
      }),
    ),
  ];
  const mine = [item(pr(9, { author: { login: 'robin' }, ...talk(['lee', 3]) }, { own: true }))];
  const news = changesOf(asked, mine, 'robin', LOOKED);
  expect(news).toEqual({ fresh: 2, replies: 2, again: 1 });
  expect(changedWords(news).says).toBe('2 new, 2 replies, 1 changed');
  expect(changesOf(asked, mine, 'robin', LOOKED + 9 * HOUR)).toEqual({ fresh: 0, replies: 0, again: 0 });
  expect(changedWords({ fresh: 0, replies: 0, again: 0 }).says).toBe('Nothing new');
  expect(changedWords(null).says).toBe('Nothing yet');
});

test('yours to do and what is with others', () => {
  const own = (n: number, raw: Partial<RawPr>) => item(pr(n, { author: { login: 'robin' }, ...raw }, { own: true }));
  const waits = own(8, {
    reviewRequests: { nodes: [{ requestedReviewer: { login: 'kim' } }] },
    timelineItems: {
      nodes: [{ __typename: 'ReviewRequestedEvent', createdAt: at(-48), requestedReviewer: { login: 'kim' } }],
    },
  });
  const stuck = own(9, { mergeable: 'CONFLICTING' });
  expect(yoursWords([item(pr(1)), item(pr(2))], [waits, stuck], {})).toEqual({
    says: '2 to review',
    more: '2 min, 1 of yours needs you',
  });
  expect(yoursWords([item(pr(1))], [], { 'acme/web#1': 'approved' })).toEqual({
    says: '0 to review',
    more: 'Nothing of yours is stuck',
  });
  expect(othersWords([waits, stuck], {}, LOOKED)).toEqual({ says: '1 of yours', more: 'kim has had one for 2 days' });
  expect(othersWords([], {}, LOOKED)).toEqual({ says: 'None of yours', more: 'Nobody has work of yours' });
});

test('comments are a fact, also while they are not known', () => {
  const [person, bot] = [
    { bot: false, hidden: false },
    { bot: true, hidden: false },
  ] as never[];
  expect(saidWords(undefined, 0)).toBe('Loading');
  expect(saidWords([], 0)).toBe('None');
  expect(saidWords([person!, bot!, bot!], 1)).toBe('1, 1 open thread, 2 by bots');
});
