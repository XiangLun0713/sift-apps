import { expect, test } from 'bun:test';
import { syncedWords } from './when';

test('says the day unless it is today', () => {
  const now = new Date('2026-12-24T11:00:00');
  const s = (t: string) => new Date(t).getTime() / 1000;
  expect(syncedWords(s('2026-12-24T09:05:30'), now)).toBe('today 09:05');
  expect(syncedWords(s('2026-12-23T18:05:00'), now)).toBe('23 Dec 18:05');
  expect(syncedWords(null, now)).toBe('never');
});
