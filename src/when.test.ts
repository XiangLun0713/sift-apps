import { expect, test } from 'bun:test';
import { laterWords, nextWords, syncedWords } from './when';

test('says the day unless it is today', () => {
  const now = new Date('2026-12-24T11:00:00');
  const s = (t: string) => new Date(t).getTime() / 1000;
  expect(syncedWords(s('2026-12-24T09:05:30'), now)).toBe('today 09:05');
  expect(syncedWords(s('2026-12-23T18:05:00'), now)).toBe('23 Dec 18:05');
  expect(syncedWords(null, now)).toBe('never');
});
test('names the day of the next check unless it is today', () => {
  // A Thursday.
  const now = new Date('2026-12-24T17:58:00');
  const s = (t: string) => new Date(t).getTime() / 1000;
  expect(nextWords(s('2026-12-24T21:00:00'), now)).toBe('21:00');
  expect(nextWords(s('2026-12-25T09:00:00'), now)).toBe('Fri 09:00');
  expect(nextWords(s('2026-12-28T09:00:00'), now)).toBe('Mon 09:00');
  expect(nextWords(s('2026-12-31T09:00:00'), now)).toBe('31 Dec 09:00');
  expect(laterWords({ at: s('2026-12-24T21:00:00'), limited: false }, now)).toBe('Next check 21:00');
  expect(laterWords({ at: s('2026-12-24T21:00:00'), limited: true }, now)).toBe('Waiting until 21:00');
  expect(laterWords({ at: null, limited: false }, now)).toBe('Checks are off');
});
