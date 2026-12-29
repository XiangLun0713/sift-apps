import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Item } from '../groups';
import { type RawPr, RULES, toItems, toPr } from '../model';
import { newsSince, type Standing } from './news';

const HEAD = 'a'.repeat(40);
const pull = (number: number, over: Partial<RawPr> = {}): RawPr => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number,
  title: 'A secret plan',
  url: `https://github.com/acme/web/pull/${number}`,
  isDraft: false,
  state: 'OPEN',
  createdAt: '2026-01-05T08:00:00Z',
  updatedAt: '2026-01-06T08:00:00Z',
  author: { login: 'kim' },
  additions: 1,
  deletions: 0,
  changedFiles: 1,
  baseRefName: 'main',
  headRefName: `feat/${number}`,
  headRefOid: HEAD,
  mergeable: 'MERGEABLE',
  reviewDecision: 'REVIEW_REQUIRED',
  viewerLatestReview: null,
  reviewRequests: { nodes: [{ requestedReviewer: { login: 'robin' } }] },
  latestReviews: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  reviewThreads: { nodes: [] },
  ...over,
});
const pr = (raw: RawPr) => toPr(raw, 'robin', null, RULES);
const asked = (...all: RawPr[]) => toItems(all.map(pr));
const mine = (...all: Partial<RawPr>[]) =>
  asked(
    ...all.map((over, i) =>
      pull(21 + i, {
        author: { login: 'robin' },
        reviewRequests: { nodes: [{ requestedReviewer: { login: 'kim' } }] },
        ...over,
      }),
    ),
  );
const ci = (state: string) => ({ commits: { nodes: [{ commit: { statusCheckRollup: { state } } }] } });
type Look = [Item[], Item[]];
/** What is said at each look after the first. */
const all = (looks: Look[], quiet = (_: string) => false) => {
  let was: Standing = {};
  return looks
    .map((l) => {
      const { now, news } = newsSince(was, ...l, quiet);
      // It is kept as text between two starts of Sift.
      was = JSON.parse(JSON.stringify(now));
      return news.map((n) => `${n.kind}: ${n.text}`);
    })
    .slice(1);
};
const told = (was: Look, now: Look, quiet?: (key: string) => boolean) => all([was, now], quiet)[0]!;

test('nothing is said when nothing changed', () => {
  expect(told([asked(pull(1)), mine({})], [asked(pull(1)), mine({})])).toEqual([]);
});

test('someone new asks you, or your team', () => {
  const team = pull(3, { reviewRequests: { nodes: [{ requestedReviewer: { slug: 'web' } }] } });
  expect(told([[], []], [asked(team, pull(2)), []])).toEqual([
    'review: kim needs your review of web #2.',
    'other: kim asked your team to review web #3.',
  ]);
});

test('one that is not ready for you says so only once it is', () => {
  const failing = asked(pull(1, ci('FAILURE')));
  expect(told([[], []], [failing, []])).toEqual([]);
  expect(told([failing, []], [asked(pull(1)), []])).toEqual(['review: kim needs your review of web #1.']);
});

test('a push after your review, and the end of a snooze', () => {
  expect(told([asked(pull(1)), []], [asked(pull(1, { changedSince: true })), []])).toEqual([
    'review: web #1 has changed since your review.',
  ]);
  const later = asked(pull(1)).map((i) => ({ ...i, group: 'later' as const }));
  expect(told([later, []], [asked(pull(1)), []])).toEqual(['review: web #1 is back from its snooze.']);
});

test('your own PR speaks up when it is your move or ready, and is quiet while it waits', () => {
  const was = mine({}, {}, {});
  const now = mine({ reviewDecision: 'APPROVED' }, ci('FAILURE'), { isInMergeQueue: true });
  expect(told([[], was], [[], now])).toEqual([
    'mine: Your web #21 is ready to merge.',
    'mine: Your web #22: fix the failed checks.',
  ]);
  expect(told([[], now], [[], was])).toContain('other: Your web #22: waiting for kim.');
});

test('what you did yourself is no news, and neither is a PR you just opened', () => {
  const [was, now] = [mine({}), mine({ reviewDecision: 'APPROVED' })];
  expect(told([[], was], [[], now], (key) => key === 'acme/web#21')).toEqual([]);
  expect(told([[], []], [[], mine(ci('FAILURE'))])).toEqual([]);
});

const DRAFT = { isDraft: true, reviewRequests: { nodes: [] } };
const READY = 'mine: Your web #21: mark it ready for review.';
const PUSHED = { headRefOid: 'b'.repeat(40) };
const yours = (...looks: Partial<RawPr>[]) => all(looks.map((over): Look => [[], mine({ ...DRAFT, ...over })]));
const theirs = (...looks: Partial<RawPr>[]) => all(looks.map((over): Look => [asked(pull(1, over)), []]));

test('checks that run again are no news, until you push', () => {
  const [runs, done] = [ci('PENDING'), ci('SUCCESS')];
  expect(yours(runs, done, runs, done, runs, done)).toEqual([[READY], [], [], [], []]);
  expect(yours(runs, done, { ...runs, ...PUSHED }, { ...done, ...PUSHED })).toEqual([[READY], [], [READY]]);
  const ask = 'review: kim needs your review of web #1.';
  const fails = ci('FAILURE');
  expect(theirs(fails, done, fails, done)).toEqual([[ask], [], []]);
  expect(theirs(fails, done, { ...fails, ...PUSHED }, { ...done, ...PUSHED })).toEqual([[ask], [], [ask]]);
});

test('ready to merge is said again once failed checks pass, and the same failure only once', () => {
  const yes = { ...DRAFT, isDraft: false, reviewDecision: 'APPROVED' };
  const [ok, runs, fails] = [ci('SUCCESS'), ci('PENDING'), ci('FAILURE')].map((c) => ({ ...yes, ...c }));
  const [ready, broken] = ['mine: Your web #21 is ready to merge.', 'mine: Your web #21: fix the failed checks.'];
  expect(yours(runs!, ok!, fails!, runs!, ok!)).toEqual([[ready], [broken], [], [ready]]);
  expect(yours(ok!, fails!, runs!, fails!, ok!, runs!, ok!)).toEqual([[broken], [], [], [ready], [], []]);
});

test('while GitHub works out whether it merges, its last answer counts for the same code', () => {
  const [clash, unknown] = [{ mergeable: 'CONFLICTING' }, { mergeable: 'UNKNOWN' }] as const;
  expect(yours(clash, unknown, unknown, clash)).toEqual([[], [], []]);
  expect(theirs(clash, unknown, unknown, clash)).toEqual([[], [], []]);
  expect(yours({}, unknown, clash)).toEqual([[], ['mine: Your web #21: resolve the conflicts with main.']]);
  expect(yours(clash, { ...unknown, ...PUSHED })).toEqual([[READY]]);
});

test('someone who says something again is news, also on the same code', () => {
  const said = (...who: string[]) => ({
    reviewThreads: {
      nodes: [
        {
          ...{ id: 'T1', isResolved: false, path: 'a.ts', line: 1 },
          comments: {
            nodes: who.map((login, i) => ({ author: { login }, bodyText: '', createdAt: `2026-01-06T0${i}:00:00Z` })),
          },
        },
      ],
    },
  });
  const [one, two] = [said('robin', 'kim'), said('robin', 'kim', 'robin')];
  const three = said('robin', 'kim', 'robin', 'kim');
  const reply = 'review: You have a reply on web #1.';
  expect(theirs(two, three, two, three)).toEqual([[reply], [], []]);
  expect(theirs(one, two, three).at(-1)).toEqual([reply]);
  expect(yours(one, two, three).at(-1)).toEqual(['mine: Your web #21: reply to kim.']);
});

test('a review that comes again is news, and so is the end of each snooze', () => {
  const by = (state: string) => ({ latestReviews: { nodes: [{ author: { login: 'kim' }, state }] }, isDraft: false });
  const [no, yes] = [by('CHANGES_REQUESTED'), { ...by('APPROVED'), reviewDecision: 'APPROVED' }];
  const ready = 'mine: Your web #21 is ready to merge.';
  expect(yours(no, yes, no, yes)).toEqual([[ready], ['mine: Your web #21: make the changes kim asked for.'], [ready]]);
  const awake: Look = [asked(pull(1)), []];
  const later: Look = [awake[0].map((i) => ({ ...i, group: 'later' as const })), []];
  const back = 'review: web #1 is back from its snooze.';
  expect(all([awake, later, awake, later, awake])).toEqual([[], [back], [], [back]]);
});

test('one that you and a bot share is told once', () => {
  const raw = pull(1, { author: { login: 'bot', __typename: 'Bot' } });
  const both: Look = [asked(raw), asked(raw)];
  expect(all([[[], []], both, both, both])).toEqual([['review: bot needs your review of web #1.'], [], []]);
});

test('it never says a title, because others can see your screen', () => {
  const said = told([[], mine({})], [asked(pull(1), pull(2, { changedSince: true })), mine(ci('FAILURE'))]);
  expect(said).toHaveLength(3);
  expect(said.join()).not.toContain('secret');
});

test('the pet has no way to approve, post or merge', () => {
  const code = readdirSync(import.meta.dir)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(import.meta.dir, f), 'utf8'))
    .join('\n');
  // The parts of Sift that send something, and the calls behind them.
  for (const way of ['review', 'hold', 'answers', 'drafts', 'drafting', 'threads', 'remarks', 'notices', 'checked'])
    expect(code).not.toMatch(new RegExp(`\\bsift\\.${way}\\b|\\{[^}]*\\b${way}\\b[^}]*\\}: Sift\\b`));
  expect(code).not.toMatch(/\bown\.(openOwn|openEdit|confirmOwn|toDraft|close|reopen|save|update|handOff)\b/);
  // Only the commands of its window on the desktop, which open and move nothing but the pet.
  const calls = new Set([...code.matchAll(/\bapi\.(\w+)/g)].map((m) => m[1]!));
  expect([...calls].sort()).toEqual(['askPet', 'petGround', 'petNow', 'petPointer', 'petTakes', 'setPet']);
});
