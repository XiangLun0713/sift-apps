import { expect, test } from 'bun:test';
import { isStroked, NO_STROKE, stroke } from './stroke';

/** A hand at these places, one after the other, with this many milliseconds between them. */
const hand = (places: number[], every = 60) => places.reduce((s, x, i) => stroke(s, x, i * every), NO_STROKE);

test('a hand that goes to and fro strokes it', () => {
  expect(isStroked(hand([10, 25, 40, 25, 10, 25, 40, 25, 10]))).toBe(true);
});

test('a hand that passes over, trembles or is slow does not', () => {
  expect(isStroked(hand([0, 10, 20, 30, 40, 50, 60, 70, 80]))).toBe(false);
  expect(isStroked(hand([40, 42, 40, 42, 40, 42, 40, 42, 40]))).toBe(false);
  expect(isStroked(hand([10, 40, 10, 40, 10, 40], 600))).toBe(false);
});
