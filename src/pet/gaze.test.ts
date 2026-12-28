import { expect, test } from 'bun:test';
import { gaze } from './gaze';

test('its eyes turn to the pointer, and never leave its face', () => {
  expect(gaze([100, 100], [100, 100])).toEqual([0, 0]);
  expect(gaze([100, 100], [170, 100])).toEqual([0.5, 0]);
  expect(gaze([100, 100], [100, 900])).toEqual([0, 1]);
  const [x, y] = gaze([100, 100], [-900, -900]);
  expect(Math.hypot(x, y)).toBeCloseTo(1);
  expect(x).toBeLessThan(0);
  expect(y).toBeLessThan(0);
});
