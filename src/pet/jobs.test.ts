import { expect, test } from 'bun:test';
import { clashesOf } from '../clash/order';
import { type RawPr, RULES, toPr } from '../model';
import { clashesNow, type Job, jobAt, newClashes, ownNow, pairsOf, reviewsNow, teller, untold } from './jobs';

const pull = (number: number, over: Partial<RawPr> = {}): RawPr => ({
  repository: { name: 'web', owner: { login: 'acme' } },
  number,
  title: 'A secret plan',
  url: `https://github.com/acme/web/pull/${number}`,
  isDraft: false,
  state: 'OPEN',
  createdAt: `2026-01-${number}T08:00:00Z`,
  updatedAt: '2026-01-06T08:00:00Z',
  author: { login: 'robin' },
  additions: 1,
  deletions: 0,
  changedFiles: 1,
  baseRefName: 'main',
  headRefName: `feat/${number}`,
  headRefOid: 'a'.repeat(40),
  mergeable: 'MERGEABLE',
  reviewDecision: 'REVIEW_REQUIRED',
  viewerLatestReview: null,
  reviewRequests: { nodes: [{ requestedReviewer: { login: 'kim' } }] },
  latestReviews: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  reviewThreads: { nodes: [] },
  ...over,
});
const pr = (number: number, over?: Partial<RawPr>) => toPr(pull(number, over), 'robin', null, RULES);
const FAILS = { commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' } } }] } } as Partial<RawPr>;
const READY = { reviewDecision: 'APPROVED', reviewRequests: { nodes: [] } } as Partial<RawPr>;
const DRAFT = { isDraft: true };

test('one pet tells each thing: the one whose job it is, or else the one that tells all', () => {
  const says = (...jobs: Job[]) => (['reviews', 'own', 'clashes'] as const).map((about) => teller(about, jobs));
  expect(says('all')).toEqual([0, 0, -1]);
  expect(says('all', 'reviews', 'clashes')).toEqual([1, 0, 2]);
  // Two with the same job do not both tell it.
  expect(says('own', 'own', 'none')).toEqual([-1, 0, -1]);
  expect(untold(['own', 'own'])).toEqual(['reviews']);
  expect(untold(['none', 'all'])).toEqual([]);
});

test('without a choice the first tells all and the others nothing, as before', () => {
  expect([0, 1, 2].map((at) => jobAt(at, undefined))).toEqual(['all', 'none', 'none']);
  for (const wrong of ['toString', 3, null]) expect(jobAt(1, wrong)).toBe('none');
  expect(jobAt(1, 'own')).toBe('own');
});

test('it says how many reviews wait, and where to start', () => {
  const start = () => 'Start with web #11.';
  expect(reviewsNow([pr(11), pr(12)], start)).toMatchObject({
    text: '2 reviews wait for you. Start with web #11.',
    sign: { count: 2, is: 'plain' },
  });
  expect(reviewsNow([pr(11)], start).text).toStartWith('One review waits for you.');
  expect(reviewsNow([], start)).toEqual({ text: 'No review waits for you.', sign: null });
});

test('of your own, failed checks come first, and its flag has the colour of that', () => {
  const bad = ownNow([pr(11, DRAFT), pr(12, FAILS), pr(13, READY), pr(14)]);
  expect(bad.text).toBe('Your web #12: fix the failed checks. One more needs you. One is ready to merge.');
  expect(bad).toMatchObject({ pr: { n: 12 }, sign: { count: 2, is: 'bad' } });
  expect(ownNow([pr(11, DRAFT)]).sign).toMatchObject({ count: 1, is: 'plain' });
  const good = ownNow([pr(13, READY), pr(15, READY)]);
  expect(good.text).toBe('Your web #13: merge it. One more is ready too.');
  expect(good.sign).toMatchObject({ count: 2, is: 'good' });
  // With a reviewer, there is nothing to do.
  expect(ownNow([pr(14)])).toEqual({ text: 'None of your PRs needs you now.', sign: null });
});

test('a clash is one pair and not two, and a pair that was there is no news', () => {
  const prs = [pr(11), pr(12), pr(13)];
  const ref = (number: number) => ({ owner: 'acme', repo: 'web', number });
  const all = [
    { a: ref(12), b: ref(11), files: ['a.ts'] },
    { a: ref(12), b: ref(13), files: ['a.ts'] },
  ];
  const pairs = pairsOf(prs, (key) => clashesOf(key, all, prs));
  expect(pairs).toHaveLength(2);
  const { text, sign } = clashesNow(pairs);
  expect(text).toBe(
    'web #11 and web #12 clash. Merge web #11 first, because it was opened first. One more pair clashes too.',
  );
  expect(sign).toEqual({ about: 'clashes', count: 2, is: 'bad' });
  expect(newClashes(new Set([pairs[0]!.key]), pairs).map((n) => n.text)).toEqual(['web #12 and web #13 clash.']);
  expect(clashesNow([])).toEqual({ text: 'No PR in your lists clashes with another.', sign: null });
});

test('nothing it says holds a title', () => {
  const prs = [pr(11, FAILS), pr(12, READY)];
  for (const { text } of [ownNow(prs), reviewsNow(prs, () => '')]) expect(text).not.toContain('secret');
});
