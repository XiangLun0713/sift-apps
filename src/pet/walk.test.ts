import { expect, test } from 'bun:test';
import { PET } from './ground';
import { type Body, born, hold, hop, letGo, step } from './walk';

const ROOM = { width: 300, height: 100 };
const LAST = ROOM.width - PET.width;
/** Lives on for this many seconds, and gives every moment of it. */
function live(b: Body, seconds: number, { room = ROOM, stays = false, random = Math.random, now = 0 } = {}) {
  const all: Body[] = [];
  for (let t = 0; t < seconds * 50; t++) all.push(step(all.at(-1) ?? b, 0.02, now + t * 20, room, stays, random));
  return all;
}
/** The same dice for every run. */
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

test('it walks about for minutes and never leaves its room', () => {
  const all = live(born(ROOM), 300, { random: dice(7) });
  expect(all.every((b) => b.x >= 0 && b.x <= LAST && b.y === ROOM.height)).toBe(true);
  expect(new Set(all.map((b) => b.does))).toEqual(new Set(['walk', 'sit', 'wave', 'sleep']));
  expect(new Set(all.filter((b) => b.does === 'walk').map((b) => b.way))).toEqual(new Set([1, -1]));
});

test('it turns round at the wall', () => {
  const walking: Body = { ...born(ROOM), x: LAST - 1, does: 'walk', until: Infinity };
  expect(live(walking, 1).at(-1)).toMatchObject({ way: -1, does: 'walk' });
  expect(live({ ...walking, x: 1, way: -1 }, 1).at(-1)).toMatchObject({ way: 1, does: 'walk' });
});

test('one that stays put never takes a step, also when it was walking', () => {
  const walking: Body = { ...born(ROOM), does: 'walk', until: Infinity };
  const all = live(walking, 120, { stays: true, random: dice(3) });
  expect(all.some((b) => b.does === 'walk')).toBe(false);
  expect(new Set(all.map((b) => b.x)).size).toBe(1);
});

test('a hop leaves the floor and ends on it', () => {
  const all = live(hop(born(ROOM)), 1);
  expect(Math.min(...all.map((b) => b.y))).toBeLessThan(ROOM.height - 20);
  expect(all.at(-1)?.y).toBe(ROOM.height);
});

test('in your hand it stays with the pointer, and once let go it falls to the floor inside its room', () => {
  const held = hold(born(ROOM), 290, 20);
  expect(held.x + PET.width / 2).toBe(290);
  expect(step(held, 0.02, 0, ROOM)).toEqual(held);
  const down = live(letGo(held), 2, { stays: true }).at(-1)!;
  expect(down.y).toBe(ROOM.height);
  expect(down.x).toBeLessThanOrEqual(LAST);
});

test('a room that gets smaller takes the pet with it', () => {
  const small = { width: 120, height: 60 };
  expect(step({ ...born(ROOM), x: LAST, until: Infinity }, 0.02, 0, small)).toMatchObject({ x: 40, y: 60 });
});
