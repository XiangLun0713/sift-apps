import { expect, test } from 'bun:test';
import type { RawPr } from '../../model';
import { rawOf } from '../branch';
import { canStack, chainOf, cutAt, firstWords, groundOf, layersOfPrs, sayAll, stepsOf, whyWhole } from './plan';

const commits = ['a', 'b', 'c', 'd'].map((oid) => ({ oid, text: `Do ${oid}\n\nBecause of ${oid}.` }));
const look = (over = {}) => ({ commits, files: [], template: '', behind: 0, straight: true, ...over });
const branch = {
  at: { owner: 'acme', repo: 'web', branch: 'x' },
  commit: 'x',
  title: '',
  base: 'main',
  pushed: '',
  commits: 1,
};
const pr = (number: number, from: string, into: string, over: Partial<RawPr> = {}): RawPr => ({
  ...rawOf(branch, into, look(), 'robin'),
  number,
  title: `Part ${number}`,
  headRefName: from,
  headRefOid: `${number}`,
  ...over,
});
const numbers = (all: RawPr[]) => all.map((r) => r.number);

test('a branch is cut only between commits that stand in one line', () => {
  expect(whyWhole(look())).toBe('');
  expect(whyWhole(look({ commits: commits.slice(1, 2) }))).toContain('only one');
  expect(whyWhole(look({ straight: false }))).toContain('Rebase it first');
  expect(whyWhole(look({ straight: false, commits: Array(250).fill(commits[0]) }))).toContain('more commits');
});
test('every commit is in one layer, whatever is cut', () => {
  const of = (cuts: string[]) => cutAt(commits, cuts).map((l) => l.map((c) => c.oid).join(''));
  expect(of([])).toEqual(['abcd']);
  expect(of(['c', 'a'])).toEqual(['a', 'bc', 'd']);
  expect(of(['d', 'gone'])).toEqual(['abcd']);
});
test('the top layer keeps the branch, and the others get a name after it', () => {
  expect(firstWords(commits.slice(0, 1), 0, 2, 'feat/x', '')).toEqual({
    name: 'feat/x-1',
    title: 'Do a',
    body: 'Because of a.',
  });
  expect(firstWords(commits.slice(1), 1, 2, 'feat/x', '')).toEqual({
    name: 'feat/x',
    title: 'Do b',
    body: '- Do b\n- Do c\n- Do d',
  });
  expect(firstWords(commits, 0, 1, 'feat/x', '## Why').body).toBe('## Why');
});
test('only open PRs of your own that nothing holds can become a layer', () => {
  const all = [
    pr(1, 'a', 'main'),
    pr(2, 'b', 'main', { author: { login: 'kim' } }),
    pr(3, 'c', 'main', { stack: { size: 2 } }),
    pr(4, 'd', 'main', { isCrossRepository: true }),
    pr(5, 'e', 'main', { isInMergeQueue: true }),
    pr(6, 'f', 'main', { state: 'CLOSED' }),
  ];
  expect(numbers(canStack(all, 'robin'))).toEqual([1]);
});
test('PRs that stand on each other are found from any of them, and a circle ends', () => {
  const all = [pr(3, 'c', 'b'), pr(1, 'a', 'main'), pr(2, 'b', 'a'), pr(9, 'z', 'main')];
  for (const r of all.slice(0, 3)) expect(numbers(chainOf(r, all))).toEqual([1, 2, 3]);
  expect(numbers(chainOf(all[3]!, all))).toEqual([9]);
  const ring = [pr(1, 'a', 'b'), pr(2, 'b', 'a')];
  expect(numbers(chainOf(ring[0]!, ring))).toEqual([2, 1]);
  const elsewhere = pr(4, 'main', 'x', { repository: { name: 'web', owner: { login: 'globex' } } });
  expect(numbers(chainOf(all[3]!, [...all, elsewhere]))).toEqual([9]);
});
test('the bottom layer goes where the stack went before, never into one of its own layers', () => {
  expect(groundOf([pr(2, 'b', 'a'), pr(1, 'a', 'release')])).toBe('release');
  expect(groundOf([pr(1, 'a', 'b'), pr(2, 'b', 'a')])).toBe('main');
});
test('only a PR whose target is another one is changed, from the bottom up', () => {
  const at = { owner: 'acme', repo: 'web' };
  const turned = stepsOf(at, layersOfPrs([pr(2, 'b', 'a'), pr(1, 'a', 'main')]), true, false);
  expect(turned).toMatchObject([
    { do: 'target', pr: { number: 2 }, commit: '2', was: 'a', base: 'main' },
    { do: 'target', pr: { number: 1 }, commit: '1', was: 'main', base: 'b' },
  ]);
  expect(sayAll(turned)).toBe('This changes the target of 2 PRs.');
  const same = layersOfPrs([pr(1, 'a', 'main'), pr(2, 'b', 'a')]);
  expect(stepsOf(at, same, true, false)).toEqual([]);
  expect(sayAll([])).toContain('nothing to do');
  expect(stepsOf(at, same, true, true).map((s) => s.do)).toEqual(['join']);
});
