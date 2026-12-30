import { expect, test } from 'bun:test';
import { holdFor, isSecond } from './hold';

test('the riskier the PR, the longer the hold, and an unknown risk is never a tap', () => {
  expect([holdFor('low'), holdFor('medium'), holdFor('high'), holdFor(null)]).toEqual([0, 700, 1500, 1500]);
});

test('what you have not seen makes any hold longer, and a low risk a hold too', () => {
  expect(holdFor('low', false, 0.01)).toBeGreaterThanOrEqual(700);
  for (const risk of ['low', 'medium', 'high', null] as const) {
    expect(holdFor(risk, false, 0.5)).toBeGreaterThan(holdFor(risk));
    expect(holdFor(risk, false, 1)).toBeGreaterThan(holdFor(risk, false, 0.5));
  }
  expect(holdFor('high', false, 1)).toBe(3_000);
});

test('a press right after a decision counts for that PR only, and undoing it leaves you free to press again', () => {
  const sent = { pr: 'acme/web#11', at: 10_000 };
  expect(isSecond(sent, 'acme/web#21', 10_250)).toBe(true);
  expect(isSecond(sent, 'acme/web#21', 11_000)).toBe(false);
  expect(isSecond(sent, 'acme/web#11', 10_250)).toBe(false);
  expect(isSecond({ pr: '', at: 0 }, 'acme/web#21', 100)).toBe(false);
});
