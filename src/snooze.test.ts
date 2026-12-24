import { expect, test } from 'bun:test';
import type { Item } from './model';
import { nextMorning, settle, tidy, untilWords, whenWords } from './snooze';

const item = (...prs: [string, string][]) =>
  ({
    id: prs[0]![0],
    group: 'read',
    prs: prs.map(([key, oid]) => ({ key, raw: { headRefOid: oid } })),
  }) as unknown as Item;

test('the next working morning', () => {
  const at = (s: string) => nextMorning(new Date(s)).toDateString();
  expect(at('2026-12-23T16:00:00')).toBe('Thu Dec 24 2026');
  expect(at('2026-12-24T02:00:00')).toBe('Fri Dec 25 2026');
  expect(at('2026-12-25T16:00:00')).toBe('Mon Dec 28 2026');
  expect(nextMorning(new Date('2026-12-23T16:00:00')).getHours()).toBe(8);
  expect([whenWords(new Date('2026-12-23T16:00:00')), whenWords(new Date('2026-12-25T16:00:00'))]).toEqual([
    'tomorrow',
    'Monday',
  ]);
  expect(untilWords({ commit: 'a' }, new Date())).toBe('until a push');
});

test('sleeps until its time or a push', () => {
  const group = (i: Item, s: Parameters<typeof settle>[1], now = 5) => settle([i], s, now)[0]!.group;
  expect(group(item(['a', '1']), { a: { until: 9 } })).toBe('later');
  expect(group(item(['a', '1']), { a: { until: 5 } })).toBe('read');
  expect(group(item(['a', '1']), { a: { commit: '1' } })).toBe('later');
  expect(group(item(['a', '2']), { a: { commit: '1' } })).toBe('read');
});

test('a stack wakes when any of its PRs does', () => {
  const s = { a: { commit: '1' }, b: { commit: '1' } };
  expect(settle([item(['a', '1'], ['b', '1'])], s, 0)[0]!.group).toBe('later');
  expect(settle([item(['a', '1'], ['b', '2'])], s, 0)[0]!.group).toBe('read');
  expect(settle([item(['a', '1'], ['b', '1'], ['c', '1'])], s, 0)[0]!.group).toBe('read');
});

test('forgets what has ended', () => {
  expect(Object.keys(tidy({ a: { until: 1 }, b: { until: 9 }, c: { commit: '1' } }, 5))).toEqual(['b', 'c']);
});
