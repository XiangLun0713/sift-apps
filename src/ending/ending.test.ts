import { expect, test } from 'bun:test';
import type { RawPr } from '../model';
import { didWords, restWords, type Said, today } from './ending';

const said = (key: string, over: Partial<Said> = {}): Said => ({
  key,
  raw: {} as RawPr,
  verdict: 'APPROVE',
  comments: 0,
  at: new Date(2026, 0, 7, 9).getTime(),
  ...over,
});

test('only what you said today is listed, the newest first', () => {
  const all = [said('old', { at: new Date(2026, 0, 6, 23, 59).getTime() }), said('first'), said('second')];
  expect(today(all, new Date(2026, 0, 7, 18).getTime()).map((s) => s.key)).toEqual(['second', 'first']);
});

test('each one says the verdict that went out, and how many comments', () => {
  expect(didWords(said('a'))).toBe('Approved');
  expect(didWords(said('a', { verdict: 'COMMENT', comments: 1 }))).toBe('Commented, 1 comment');
  expect(didWords(said('a', { verdict: 'REQUEST_CHANGES', comments: 3 }))).toBe('Asked for changes, 3 comments');
});

test('what did not fit is named by its first', () => {
  expect(restWords('Tidy the docs', 1)).toBe('“Tidy the docs” did not fit.');
  expect(restWords('Tidy the docs', 4)).toBe('“Tidy the docs” and 3 more did not fit.');
});
