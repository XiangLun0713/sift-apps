import { expect, test } from 'bun:test';
import type { Queue } from '../api';
import { link, prOf, type RawPr } from '../model';
import { RULES } from '../risk';
import { keepQueue } from './keepQueue';

const raw = (number: number, headRefName = `b${number}`, baseRefName = 'main') =>
  ({
    repository: { name: 'web', owner: { login: 'acme' } },
    number,
    title: `Change ${number}`,
    author: { login: 'kim' },
    headRefName,
    baseRefName,
    additions: 1,
    deletions: 0,
    viewerLatestReview: null,
    reviewRequests: { nodes: [] },
    latestReviews: { nodes: [] },
    commits: { nodes: [] },
    reviewThreads: { nodes: [] },
  }) as unknown as RawPr;
const queueOf = (asked: RawPr[], mine: RawPr[] = []): Queue => ({
  queue: { me: 'robin', asked, mine, agents: [], failed: [] },
  by: 'claude',
  briefs: {},
  checks: {},
});

test('a check without news keeps the old queue', () => {
  const old = queueOf([raw(1), raw(2)], [raw(3)]);
  expect(keepQueue(old, structuredClone(old))).toBe(old);
});

test('news about one PR leaves the others as they were, also when they moved', () => {
  const old = queueOf([raw(1), raw(2)], [raw(3)]);
  const next = structuredClone(old);
  next.queue!.asked = [raw(9), { ...raw(1), title: 'News' }, raw(2)];
  const now = keepQueue(old, next);
  expect(now).toEqual(next);
  expect(now.queue!.asked[1]).not.toBe(old.queue!.asked[0]);
  expect(now.queue!.asked[2]).toBe(old.queue!.asked[1]!);
  expect(now.queue!.mine).toBe(old.queue!.mine);
});

test('a PR that left, a failure and what Claude said are all news', () => {
  const old = queueOf([raw(1), raw(2)]);
  const less = keepQueue(old, queueOf([raw(1)]));
  expect(less.queue!.asked).toHaveLength(1);
  const failed = structuredClone(old);
  failed.queue!.failed = ['#1: gone'];
  expect(keepQueue(old, failed)).toEqual(failed);
  const said = { ...structuredClone(old), briefs: { 'acme/web#1': { said: 'new' } } } as unknown as Queue;
  const now = keepQueue(old, said);
  expect(now).toEqual(said);
  expect(now.queue).toBe(old.queue);
  expect(keepQueue(old, { ...old, by: 'codex' }).by).toBe('codex');
  expect(keepQueue(said, old).briefs).toEqual({});
  expect(keepQueue(old, { queue: null, by: null, briefs: {}, checks: {} }).queue).toBeNull();
});

test('a PR is made again only when something it is made of changed', () => {
  const [a, b] = [raw(1), raw(2, 'b2', 'b1')];
  const made = (...all: RawPr[]) => link(all.map((r) => prOf(r, 'robin', null, RULES)));
  const [first, second] = made(a, b);
  expect(second!.parent).toBe('acme/web#1');
  const again = made(a, b);
  expect(again[0]).toBe(first!);
  expect(again[1]).toBe(second!);
  // The one below is gone, so it stands on nothing.
  expect(made(b)[0]!.parent).toBeNull();
  expect(prOf(a, 'robin', [], RULES).risk).not.toBeNull();
  expect(prOf(a, 'kim', null, RULES).own).toBe(true);
});
