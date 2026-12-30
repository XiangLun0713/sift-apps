import { expect, test } from 'bun:test';
import { firstOf } from './held';

test('the file at a height is found without measuring every file', () => {
  let looks = 0;
  const files = Array.from({ length: 300 }, (_, i) => ({
    getBoundingClientRect() {
      looks++;
      return { top: i * 100, bottom: (i + 1) * 100 };
    },
  })) as unknown as Element[];
  const at = (y: number) => firstOf(files, (box) => box.bottom > y);
  for (const n of [0, 1, 149, 299]) {
    looks = 0;
    expect(at(n * 100)).toBe(n);
    expect(looks).toBeLessThan(10);
  }
  expect(at(-50)).toBe(0);
  expect(at(30_000)).toBe(300);
  expect(firstOf([], () => true)).toBe(0);
});
