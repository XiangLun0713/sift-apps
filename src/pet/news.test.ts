import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Item } from '../groups';
import { type RawPr, RULES, toItems, toPr } from '../model';
import { newsOf, standing } from './news';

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
/** What is said on the way from one look to the next. */
const told = (was: [Item[], Item[]], now: [Item[], Item[]], quiet = (_: string) => false) =>
  newsOf(standing(...was), ...now, quiet).map((n) => `${n.kind}: ${n.text}`);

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

test('it never says a title, because others can see your screen', () => {
  const all = told([[], mine({})], [asked(pull(1), pull(2, { changedSince: true })), mine(ci('FAILURE'))]);
  expect(all).toHaveLength(3);
  expect(all.join()).not.toContain('secret');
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
