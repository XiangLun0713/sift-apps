import { expect, test } from 'bun:test';
import { nextTic, pause, TICS } from './tics';
import { DOES } from './walk';

const dice = (n: number) => () => n;

test('only a pet that rests does small things, and each fits what it does', () => {
  for (const does of DOES)
    for (const n of [0, 0.5, 0.99]) {
      const tic = nextTic(does, 'ink', dice(n));
      if (does === 'sleep') expect(tic).toBe('breathe');
      else if (does === 'sit') expect(Object.keys(TICS)).toContain(tic!);
      else expect(tic).toBeNull();
    }
  expect(nextTic(undefined, 'ink', dice(0))).toBeNull();
});

test('it is still for longer than it moves', () => {
  let [moves, rests] = [0, 0];
  for (let n = 0; n < 1; n += 0.01) {
    moves += TICS[nextTic('sit', 'new', dice(n))!];
    rests += pause(dice(n));
  }
  expect(rests).toBeGreaterThan(moves * 4);
});

test('many pets together move no more often than a few do, and a few not less than one', () => {
  const each = (pets: number) => pets / pause(dice(0.5), pets);
  for (const pets of [5, 12, 40]) expect(each(pets)).toBeCloseTo(each(4), 9);
  for (const pets of [2, 3, 4]) expect(pause(dice(0.5), pets)).toBe(pause(dice(0.5)));
});
