import { expect, test } from 'bun:test';
import { LET_GO, look, nextLook, type Point, type Taking } from './take';

type Look = [at: Point, over: boolean, pressed?: boolean, speaks?: boolean, falls?: boolean];
const after = (...looks: Look[]) =>
  looks.reduce<Taking>(
    (t, [at, over, pressed = false, speaks = false, falls = false]) => look(t, { at, over, pressed, speaks, falls }),
    LET_GO,
  ).takes;

test('a pointer that goes to the pet gets it, and loses it when it leaves', () => {
  expect(after([[10, 10], false], [[50, 50], true])).toBe(true);
  expect(after([[10, 10], false], [[50, 50], true], [[50, 50], true])).toBe(true);
  expect(after([[10, 10], false], [[50, 50], true], [[90, 90], false])).toBe(false);
});

test('a pet that walks under a pointer leaves the press to the app below, until the pointer has been away', () => {
  const under: Look[] = [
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

test('the pet that hops off a pointer you pressed it with is still yours when it lands', () => {
  const pressed: Look[] = [
    [[10, 10], false],
    [[50, 50], true],
    [[50, 50], true, true],
  ];
  const hop: Look[] = [1, 2, 3, 4, 5].map(() => [[50, 50], false]);
  expect(after(...pressed, ...hop)).toBe(false);
  expect(after(...pressed, ...hop, [[50, 50], true])).toBe(true);
  // One that went off and came by much later is not.
  const long: Look[] = Array.from({ length: 30 }, () => [[50, 50], false]);
  expect(after(...pressed, ...long, [[50, 50], true])).toBe(false);
  // And neither is one that you left yourself.
  expect(after(...pressed, [[60, 90], false], [[60, 90], true])).toBe(false);
});

test('the pet that you let go of is still yours when it lands, wherever your pointer went meanwhile', () => {
  const carried: Look[] = [
    [[10, 10], false],
    [[50, 50], true],
    [[50, 90], true, true],
  ];
  const falls: Look[] = Array.from({ length: 30 }, (_, n) => [[50, 90 + n * 5], false, false, false, true]);
  const end: Point = [50, 235];
  expect(after(...carried, ...falls)).toBe(false);
  expect(after(...carried, ...falls, [end, true])).toBe(true);
  // Once it has landed somewhere else, it can walk under your pointer like any other.
  expect(after(...carried, ...falls, [end, false], [end, true])).toBe(false);
});

test('once it speaks it stands still, so moving on it or on its words is going to it', () => {
  const under: Look[] = [
    [[50, 50], false],
    [[50, 50], true],
    [[50, 50], true, false, true],
  ];
  // News that comes while the pointer lies still takes nothing.
  expect(after(...under)).toBe(false);
  expect(after(...under, [[70, 50], true, false, true])).toBe(true);
});

test('it looks less often while the pointer is far away, and always before it can be there', () => {
  for (let far = 0; far < 3_000; far += 50) {
    const wait = nextLook(far, false, false);
    expect(wait).toBeLessThanOrEqual(Math.max(80, far / 5));
    expect(wait).toBeGreaterThanOrEqual(80);
    expect(wait).toBeLessThanOrEqual(250);
  }
  expect(nextLook(3_000, true, false)).toBe(250);
  // Near it and on the move, it looks at once.
  expect(nextLook(100, true, false)).toBe(20);
  // A window that you drag moves with your hand, wherever that is.
  expect(nextLook(3_000, true, true)).toBe(80);
});
