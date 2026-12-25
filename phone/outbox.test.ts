import { expect, test } from 'bun:test';
import type { Bag, PackedPr } from '../src/phone/bag';
import { due, type Given, type Held, markSent, nameOf, open, undoable, unpack, waiting } from './outbox';

const pr = (n: number, names: string[], commit = 'a1'): PackedPr => ({
  pr: { owner: 'acme', repo: 'web', number: n },
  key: `acme/web#${n}`,
  commit,
  title: 'A change',
  author: 'kim',
  risk: 'medium',
  minutes: 3,
  summary: '',
  questions: names.map((name) => ({ name, path: 'a.ts', line: 1, question: 'q?', why: '', comment: 'c', code: [] })),
});
const bag = (...prs: PackedPr[]): Bag => ({ at: 1, prs, more: 0, read: [] });
const given = (question: string, at = 0, over: Partial<Given> = {}): Given => ({
  id: question,
  pr: 'acme/web#1',
  commit: 'a1',
  question,
  say: 'fine',
  text: '',
  at,
  ...over,
});
const held = (b: Bag, g: Given[] = []): Held => ({ key: 'k', bag: b, given: g });
const names = (h: Held, skipped?: string[]) => open(h, skipped).map((o) => o.q.name);

test('an answered question is gone, and comes back when the author pushes', () => {
  const answered = [given('one')];
  expect(names(held(bag(pr(1, ['one', 'two'])), answered))).toEqual(['two']);
  expect(names(held(bag(pr(1, ['one', 'two'], 'b2')), answered))).toEqual(['one', 'two']);
});

test('a skipped question comes after the others', () => {
  const h = held(bag(pr(1, ['one', 'two']), pr(2, ['three'])));
  expect(names(h, [nameOf(open(h)[0]!)])).toEqual(['two', 'three', 'one']);
});

test('an answer leaves after five seconds, and can be taken back until then', () => {
  const g = [given('one', 1000)];
  expect(due(g, 5999)).toEqual([]);
  expect(undoable(g, 5999)?.id).toBe('one');
  expect(due(g, 6000).map((a) => a.id)).toEqual(['one']);
  expect(due(g, 6000)[0]).not.toHaveProperty('at');
  expect(undoable(g, 6000)).toBeUndefined();
});

test('a new queue never loses an answer the Mac has not got', () => {
  const h = held(bag(pr(1, ['one', 'two'])), markSent([given('one'), given('two')], ['one']));
  expect(waiting(h.given)).toBe(1);
  // The Mac has not packed again yet, so the answered question must not show again.
  expect(names(unpack(h, bag(pr(1, ['one']))))).toEqual([]);
  expect(unpack(h, bag()).given.map((g) => g.id)).toEqual(['two']);
});
