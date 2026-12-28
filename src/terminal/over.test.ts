import { expect, test } from 'bun:test';
import { meet, steps } from './over';

test('looks from edge to edge, close enough to meet a small button', () => {
  for (const [from, to] of [
    [0, 5],
    [10, 257],
    [758, 1504],
  ] as const) {
    const all = steps(from, to);
    expect([all[0], all.at(-1)]).toEqual([from, to]);
    for (const [i, x] of all.slice(1).entries()) expect(x - all[i]!).toBeLessThanOrEqual(32);
  }
});

test('a tip that only touches the edge does not hide the terminal', () => {
  const box = { left: 100, top: 100, right: 200, bottom: 200 };
  expect(meet({ left: 150, top: 80, right: 300, bottom: 100 }, box)).toBe(false);
  expect(meet({ left: 150, top: 80, right: 300, bottom: 101 }, box)).toBe(true);
});
