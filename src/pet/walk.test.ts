import { expect, test } from 'bun:test';
import { PET } from './ground';
import { type Body, born, drowsy, hold, hop, lasts, letGo, please, type Room, step, walked } from './walk';

const ROOM: Room = { width: 300, height: 100 };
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

test('a low fall is a landing, and a long one makes it dizzy for a while', () => {
  const falls = (y: number) => {
    const all = live(letGo({ ...born(ROOM), y }), 6, { stays: true });
    return new Set(all.map((b) => b.does));
  };
  expect(falls(ROOM.height - 60)).toContain('land');
  expect(falls(ROOM.height - 60)).not.toContain('dizzy');
  expect(falls(ROOM.height - 400)).toContain('dizzy');
  const all = live(letGo({ ...born(ROOM), y: -400 }), 6, { stays: true });
  expect(all.at(-1)?.does).toMatch(/sit|sleep/);
});

test('stroked it is happy for a while, but not in your hand or in the air', () => {
  const all = live(please(born(ROOM), 0), 4, { stays: true });
  expect(all[0]?.does).toBe('happy');
  expect(all.at(-1)?.does).toMatch(/sit|sleep/);
  expect(please(hold(born(ROOM), 50, 20), 0).does).toBe('held');
  expect(please(hop(born(ROOM)), 0).does).toBe('air');
});

test('a room that gets smaller takes the pet with it', () => {
  const small = { width: 120, height: 60 };
  expect(step({ ...born(ROOM), x: LAST, until: Infinity }, 0.02, 0, small)).toMatchObject({ x: 40, y: 60 });
});

test('looked at only when something changes, it is where it would be if it were looked at all the time', () => {
  for (const seed of [2, 5, 11]) {
    const often = live(born(ROOM), 60, { random: dice(seed) });
    const random = dice(seed);
    let b = born(ROOM);
    let [now, looks] = [0, 0];
    while (now < 58_000) {
      const wait = lasts(b, now);
      // In between, the picture glides by itself.
      const half = walked(b, wait / 2_000);
      const there = often[Math.round((now + wait / 2) / 20)]!;
      if (half.does === there.does) expect(Math.abs(half.x - there.x)).toBeLessThan(12);
      now += wait;
      b = step(b, wait / 1_000, now, ROOM, false, random);
      looks++;
    }
    expect(looks).toBeLessThan(60);
  }
});

test('a walk ends at the edge, however late that is noticed', () => {
  const walking = step({ ...born(ROOM), x: 100, does: 'walk', until: 60_000 }, 0, 0, ROOM);
  expect(walking).toMatchObject({ vx: 46, end: LAST });
  expect(lasts(walking, 0)).toBe(Math.ceil((LAST - 100) / 0.046));
  expect(step(walking, 30, 30_000, ROOM)).toMatchObject({ x: LAST, way: -1, end: 0 });
});

test('it yawns before it sleeps and stretches after, and never goes to sleep from a step', () => {
  const random = dice(5);
  const all: Body[] = [born(ROOM)];
  for (let t = 1; t < 300 * 50; t++) {
    const was = all.at(-1)!;
    all.push(drowsy(was, step(was, 0.02, t * 20, ROOM, false, random), t * 20));
  }
  const order = all.map((b) => b.does).filter((d, i, list) => d !== list[i - 1]);
  const sleeps = order.flatMap((d, i) => (d === 'sleep' && i < order.length - 1 ? [i] : []));
  expect(sleeps.length).toBeGreaterThan(3);
  for (const i of sleeps) expect([order[i - 1], order[i + 1]]).toEqual(['yawn', 'wake']);
});

test('one that sleeps on a window that goes away falls first, and does not stretch in the air', () => {
  const asleep: Body = { ...born(ROOM), does: 'sleep', until: 9_000, on: 'top 1', y: 40 };
  expect(drowsy(asleep, step(asleep, 0.02, 20, ROOM), 20).does).toBe('air');
});

/** How often it chooses to sleep, and the seconds that takes. Pets with a yawn have that first. */
function sleeps(room: Room, stays: boolean, yawns: boolean) {
  const random = dice(9);
  const [chosen, slept]: [string[], number[]] = [[], []];
  let b = born(room);
  for (let now = 0; chosen.length < 3_000;) {
    const wait = Math.max(1, lasts(b, now));
    now += wait;
    const then = step(b, wait / 1_000, now, room, stays, random);
    if (now >= b.until && b.does !== 'yawn') chosen.push(then.does);
    b = yawns ? drowsy(b, then, now) : then;
    if (b.does === 'sleep' && b.until > now) slept.push((b.until - now) / 1_000);
  }
  const share = chosen.filter((d) => d === 'sleep').length / chosen.length;
  return { share, least: Math.min(...slept), most: Math.max(...slept) };
}

test.each([false, true])('at night it goes to sleep half of the time, and for longer. With a yawn: %p', (yawns) => {
  const [day, night] = [ROOM, { ...ROOM, night: true }].map((room) => sleeps(room, false, yawns));
  expect(day!.share).toBeCloseTo(0.1, 1);
  expect(day!.most).toBeLessThanOrEqual(12);
  expect(night!.share).toBeCloseTo(0.5, 1);
  expect(night!.least).toBeGreaterThanOrEqual(30);
  expect(night!.most).toBeLessThanOrEqual(60);
  // One that stays put slept more already, and does so at night too.
  const [put, late] = [ROOM, { ...ROOM, night: true }].map((room) => sleeps(room, true, yawns));
  expect(put!.share).toBeCloseTo(0.4, 1);
  expect(late!.share).toBeGreaterThan(0.6);
  expect(late!.least).toBeGreaterThanOrEqual(30);
});

test('at night too, a sleeping pet gets up at once when there is something to say', () => {
  const asleep: Body = { ...born(ROOM), does: 'sleep', until: 60_000 };
  const all = live(hop(asleep), 1, { room: { ...ROOM, night: true } });
  expect(all[0]!.does).toBe('air');
});
