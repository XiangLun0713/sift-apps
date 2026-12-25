import { expect, test } from 'bun:test';
import { holdFor } from './hold';

test('the riskier the PR, the longer the hold, and an unknown risk is never a tap', () => {
  expect([holdFor('low'), holdFor('medium'), holdFor('high'), holdFor(null)]).toEqual([0, 700, 1500, 1500]);
});
