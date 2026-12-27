import { expect, test } from 'bun:test';
import { LET_GO, look, type Point, type Taking } from './take';

const after = (...looks: [at: Point, over: boolean, pressed?: boolean][]) =>
  looks.reduce<Taking>((t, [at, over, pressed]) => look(t, at, over, !!pressed), LET_GO).takes;

test('a pointer that goes to the pet gets it, and loses it when it leaves', () => {
  expect(after([[10, 10], false], [[50, 50], true])).toBe(true);
  expect(after([[10, 10], false], [[50, 50], true], [[50, 50], true])).toBe(true);
  expect(after([[10, 10], false], [[50, 50], true], [[90, 90], false])).toBe(false);
});

test('a pet that walks under a pointer leaves the press to the app below, until the pointer has been away', () => {
  const under: Parameters<typeof after> = [
    [[50, 50], false],
    [[50, 50], true],
    [[51, 52], true],
  ];
  expect(after(...under)).toBe(false);
  expect(after(...under, [[90, 90], false], [[50, 50], true])).toBe(true);
});

test('in your hand it stays yours, also when the pointer is faster than the pet', () => {
  expect(after([[10, 10], false], [[50, 50], true], [[200, 50], false, true])).toBe(true);
  expect(after([[10, 10], false], [[200, 50], false, true])).toBe(false);
});
