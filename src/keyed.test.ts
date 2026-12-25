import { expect, test } from 'bun:test';
import { keyed, upTo } from './keyed';

test('the same words twice still have two keys, and a new part leaves the other keys alone', () => {
  const keys = (list: string[]) => keyed(list, (s) => s).map(([key]) => key);
  expect(new Set(keys(['ok', 'ok', 'no'])).size).toBe(3);
  expect(keys(['new', 'ok', 'no']).slice(1)).toEqual(keys(['ok', 'no']));
});

test('no part can take the key of another', () => {
  const keys = keyed(['a', 'a', '2 a'], (s) => s).map(([key]) => key);
  expect(new Set(keys).size).toBe(3);
});

test('counts from zero', () => {
  expect(upTo(3)).toEqual([0, 1, 2]);
  expect(upTo(0)).toEqual([]);
});
