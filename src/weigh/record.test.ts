import { expect, test } from 'bun:test';
import type { Truer, Weighed } from '../api';
import type { Risk } from '../risk';
import { cost, idOf, inOrder, namedIn, summary, worthAsking } from './record';

/** Without answers the second judgement is high. */
const one = (n: number, risk: Risk, truer: Truer | null = null, usd: number | null = null): Weighed => ({
  pr: `acme/web#${n}`,
  code: 'one',
  title: `Change ${n}`,
  first: { risk, why: [] },
  said: { answers: [], unread: [], usd },
  truer,
});

test('news never moves what is on screen, and what you have not decided on comes first', () => {
  const [a, b, c] = [one(1, 'low', 'first'), one(2, 'low'), one(3, 'low')];
  const shown = inOrder([], [a, b]);
  expect(shown.map(idOf)).toEqual([b, a].map(idOf));
  const decided = { ...b, truer: 'second' as const };
  expect(inOrder(shown, [c, a, decided])).toEqual([decided, a, c]);
  expect(inOrder(shown, [c])).toEqual([c]);
});

test('the summary counts how often each one was right', () => {
  expect(summary([])).toBe('Nothing to compare yet.');
  expect(summary([one(1, 'high'), one(2, 'low')])).toBe('The two agree on 1 of 2 PRs.');
  // One on which they agree now has no winner.
  expect(summary([one(1, 'high', 'first'), one(2, 'low', 'second'), one(3, 'medium', 'second')])).toBe(
    'The two agree on 1 of 3 PRs. Where they differ, you said that Sift’s rules were right 0 times and the second judgement 2 times.',
  );
});

test('the cost is what was measured, or not known', () => {
  expect(cost([one(1, 'low')])).toBe('What that costs is not known yet.');
  expect(cost([one(1, 'low', null, 0.02), one(2, 'low', null, 0.05), one(3, 'low')])).toContain('US$0.035 on average');
});

test('past PRs are named by a link or in short, once each', () => {
  const text =
    'https://github.com/acme/web/pull/12/files, acme/web#12 globex/app#3; acme/web#0 not/a/pr#4 https://example.com/a/b/pull/1';
  expect(namedIn(text)).toEqual([
    { owner: 'acme', repo: 'web', number: 12 },
    { owner: 'globex', repo: 'app', number: 3 },
  ]);
});

test('Claude is not asked about tests and docs alone', () => {
  const file = (path: string) => ({ path, status: 'modified', add: 1, del: 0, patch: '+a' });
  expect(worthAsking([file('docs/a.md'), file('src/a.test.ts'), file('bun.lock')])).toBe(false);
  expect(worthAsking([file('docs/a.md'), file('src/a.ts')])).toBe(true);
  expect(worthAsking(null)).toBe(false);
});
