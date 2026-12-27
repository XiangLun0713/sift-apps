import { expect, test } from 'bun:test';
import { pull } from '../../e2e/world';
import { type RawPr, RULES, toPr } from '../model';
import { clashesOf, firstOf } from './order';

const pr = (n: number, over: Partial<RawPr> = {}) => {
  const made = pull(n, `Change ${n}`, [], over);
  return toPr(made.pr, 'robin', made.files, RULES);
};
const ref = (number: number, owner = 'acme') => ({ owner, repo: 'web', number });

test('the PR that is closest to its merge goes first, and the words say why', () => {
  const first = (a: Partial<RawPr>, b: Partial<RawPr>) => {
    const { first, why } = firstOf(pr(1, a), pr(2, b));
    expect(firstOf(pr(2, b), pr(1, a)).first.n).toBe(first.n);
    return [first.n, why];
  };
  const ok = { reviewDecision: 'APPROVED' };
  expect(first({ isDraft: true, ...ok }, {})).toEqual([2, 'the other one is a draft']);
  expect(first({}, ok)).toEqual([2, 'it is approved']);
  const red = { commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' } } }] } };
  expect(first(red, {})).toEqual([2, 'its checks pass']);
  expect(first({ createdAt: '2026-01-06T08:00:00Z' }, {})).toEqual([2, 'it was opened first']);
});

test('a clash shows on both PRs, and never on one of the same number elsewhere', () => {
  const all = [{ a: ref(1), b: ref(2), files: ['src/a.ts'] }];
  const prs = [pr(1), pr(2), pr(2, { repository: { name: 'web', owner: { login: 'globex' } } })];
  expect(clashesOf('acme/web#1', all, prs).map((c) => c.other.key)).toEqual(['acme/web#2']);
  expect(clashesOf('acme/web#2', all, prs).map((c) => c.other.key)).toEqual(['acme/web#1']);
  expect(clashesOf('globex/web#2', all, prs)).toEqual([]);
  expect(clashesOf('acme/web#1', all, [pr(1)])).toEqual([]);
});
