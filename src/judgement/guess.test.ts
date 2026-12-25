import { expect, test } from 'bun:test';
import { file, ME, pull, thread } from '../../e2e/world';
import type { Opened, Score } from '../api';
import { sortItems, sortsOf, toItems } from '../groups';
import { fileKey, type RawPr, toPr } from '../model';
import { factsFor, openedWords, sureOf, toGuess, verdictOn } from './guess';

const pr = (n: number, over: Partial<RawPr> = {}) => {
  const made = pull(n, `Change ${n}`, [file(`src/part${n}.ts`, ['a'])], over);
  return toPr(made.pr, ME, made.files, {});
};
const open = (guessed: Opened['guessed'], decided: Opened['decided']): Opened => ({
  pr: 'acme/web#1',
  guessed,
  decided,
});
const score = (n: number, over: Partial<Score> = {}): Score => ({
  last: Array.from({ length: n }, () => open('approve', 'approve')),
  right: n,
  always: n,
  enough: 20,
  beats: false,
  ...over,
});

test('a guess is made from the PR, never from who wrote it', () => {
  const facts = factsFor(
    pr(1, { isDraft: true, reviewThreads: { nodes: [thread('T', 'a.ts', 1, [['kim', 'Why?']])] } }),
  );
  expect(facts).toEqual(['repo:acme/web', 'risk:medium', 'size:small', 'draft', 'open threads']);
  expect(factsFor(pr(1, { author: { login: 'lee' } }))).toEqual(factsFor(pr(1)));
});
test('a PR waits for its files, and only the version you opened is sealed', () => {
  const [a, b] = [pr(1), pr(2)];
  const asked = toGuess([a, b, { ...pr(3), files: null }], [fileKey(a.raw)]);
  expect(asked.map((x) => [x.pr.number, x.looked])).toEqual([
    [1, true],
    [2, false],
  ]);
});
test('what Sift is least sure of comes first, and a stack goes by its least sure PR', () => {
  const [a, b, c] = [pr(1), pr(2), pr(3)];
  const items = toItems([a, b, { ...c, parent: b.key }]);
  const sealed = {
    [fileKey(a.raw)]: { sure: 0.7, opened: null },
    [fileKey(b.raw)]: { sure: 0.9, opened: null },
    [fileKey(c.raw)]: { sure: 0.6, opened: null },
  };
  const sure = sureOf(items, sealed);
  expect(sure).toEqual({ [a.key]: 0.7, [b.key]: 0.6 });
  expect(sortItems(items, 'unsure', { unblocks: {}, sure }).map((i) => i.id)).toEqual([b.key, a.key]);
  expect(sortsOf('queue', { unblocks: {} }).some(([s]) => s === 'unsure')).toBe(false);
  // Once decided there is nothing left to guess.
  sealed[fileKey(a.raw)] = { sure: 0.7, opened: open('approve', 'comment') as never };
  expect(sureOf(items, sealed)[a.key]).toBeUndefined();
});
test('the page says plainly what the guesses are worth', () => {
  expect(verdictOn(score(3))).toContain('too early');
  expect(verdictOn(score(20))).toContain('no better than that');
  expect(verdictOn(score(20, { right: 15 }))).toContain('worse than that');
  expect(verdictOn(score(20, { always: 15, beats: true }))).toContain('better than that, so the list can go by');
});
test('an open guess says what it was', () => {
  expect(openedWords(open('comment', 'comment'))).toBe('Sift had guessed that.');
  expect(openedWords(open('comment', 'approve'))).toBe('Sift had guessed you would comment.');
});
