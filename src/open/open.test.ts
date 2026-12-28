import { expect, test } from 'bun:test';
import type { BranchLook, Pushed } from '../api';
import { type RawPr, toPr } from '../model';
import { RULES } from '../risk';
import { askedBefore, firstWords, priceOf, rawOf, standsOn } from './branch';

const branch: Pushed = {
  at: { owner: 'acme', repo: 'web', branch: 'fix/empty-basket' },
  commit: 'c'.repeat(40),
  title: 'Say it',
  base: 'main',
  pushed: '2026-01-07T08:00:00Z',
  commits: 1,
};
const look = (over: Partial<BranchLook> = {}): BranchLook => ({
  commits: [{ oid: branch.commit, text: 'fix: say it\n\nThe page was blank.' }],
  files: [{ path: 'src/basket.ts', status: 'modified', add: 60, del: 0, patch: '@@ -1 +1,2 @@\n a\n+b' }],
  template: '',
  behind: 0,
  straight: true,
  ...over,
});
const mine = (over: Partial<RawPr>): RawPr => ({ ...rawOf(branch, 'main', look(), 'robin'), number: 21, ...over });

test('without Claude the words are your own commit, or the name of the branch', () => {
  expect(firstWords(branch, look())).toEqual({ title: 'fix: say it', body: 'The page was blank.' });
  expect(firstWords(branch, look({ template: '## Why' })).body).toBe('## Why');
  const two = look({ commits: [{ oid: 'x', text: 'wip' }, ...look().commits] });
  expect(firstWords(branch, two)).toEqual({ title: 'Empty basket', body: '' });
});

test('a branch on top of an open PR of yours goes into that one', () => {
  const [a, b] = ['a'.repeat(40), 'b'.repeat(40)];
  const on = look({ commits: [a, b, branch.commit].map((oid) => ({ oid, text: 'x' })) });
  const lower = mine({ headRefOid: a, headRefName: 'feat/lower' });
  const upper = mine({ headRefOid: b, headRefName: 'feat/upper' });
  expect(standsOn(branch, on, [upper, lower])).toBe('feat/upper');
  expect(standsOn(branch, look(), [lower])).toBeUndefined();
  const elsewhere = { ...upper, repository: { name: 'web', owner: { login: 'globex' } } };
  expect(standsOn(branch, on, [elsewhere])).toBeUndefined();
});

test('people you asked in the same repository are offered, the latest first and never a bot or you', () => {
  const asked = (login: string, updatedAt: string, by = 'User') =>
    mine({
      updatedAt,
      reviewRequests: { nodes: [{ requestedReviewer: { login } }, { requestedReviewer: { slug: 'web-team' } }] },
      latestReviews: { nodes: [{ author: { login: 'helper', __typename: 'Bot' }, state: 'COMMENTED' }] },
      author: { login: 'robin', __typename: by },
    });
  const all = [asked('kim', '2026-01-01T00:00:00Z'), asked('lee', '2026-01-05T00:00:00Z')];
  expect(askedBefore(branch.at, all, 'robin').map((r) => r.name)).toEqual(['lee', 'web-team', 'kim']);
  expect(askedBefore({ ...branch.at, owner: 'globex' }, all, 'robin')).toEqual([]);
  expect(askedBefore(branch.at, all, 'lee').map((r) => r.name)).toEqual(['web-team', 'kim']);
});

test('the price names who pays it, and compares it with your open PRs', () => {
  const pr = (lines: number, author = 'robin') => {
    const files = [{ path: 'src/a.ts', status: 'modified', add: lines, del: 0, patch: '@@ -1 +1,2 @@\n a\n+b' }];
    const raw = { ...rawOf(branch, 'main', look({ files }), 'robin'), author: { login: author } };
    return toPr(raw, 'robin', files, RULES);
  };
  expect(priceOf(pr(1), ['kim'], [])).toEqual({ asks: 'Asks about 3 minutes of kim.', usual: '' });
  const both = priceOf(pr(1), ['kim', 'lee'], [pr(1), pr(400), pr(2000, 'helper')]);
  expect(both.asks).toBe('Asks about 3 minutes of each of kim and lee.');
  expect(both.usual).toBe('Your open PRs ask 6 minutes on average.');
});
