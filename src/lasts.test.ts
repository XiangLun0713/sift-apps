import { expect, test } from 'bun:test';
import { lasting } from './Lasts';

test('a wait is told in seconds, and in minutes from one on', () => {
  expect([0, 59, 60, 65, 754].map(lasting)).toEqual(['0s', '59s', '1m 00s', '1m 05s', '12m 34s']);
});
