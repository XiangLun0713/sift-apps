import { expect, test } from 'bun:test';
import { holdFor, isSecond } from './hold';

test('the riskier the PR, the longer the hold, and an unknown risk is never a tap', () => {
  expect([holdFor('low'), holdFor('medium'), holdFor('high'), holdFor(null)]).toEqual([0, 700, 1500, 1500]);
});

test('a press right after a decision counts for that PR only, and undoing it leaves you free to press again', () => {
  const sent = { pr: 'acme/web#11', at: 10_000 };
  expect(isSecond(sent, 'acme/web#21', 10_250)).toBe(true);
  expect(isSecond(sent, 'acme/web#21', 11_000)).toBe(false);
  expect(isSecond(sent, 'acme/web#11', 10_250)).toBe(false);
  expect(isSecond({ pr: '', at: 0 }, 'acme/web#21', 100)).toBe(false);
});
