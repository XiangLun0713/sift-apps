import { expect, test } from 'bun:test';
import { fromCode, toCode, words } from '../spaces/code';
import { cleanAlong, company } from './company';
import { floorOf, freeOn, isFree, ledgesOf, PET, type Win } from './ground';
import { STARTERS } from './look';
import { Turns } from './turns';
import { appear, type Body, born, hop, isStill, lasts, letGo, type Room, step } from './walk';

const SIZE = { width: 1200, height: 800 };
const FLOOR = floorOf(SIZE);
const roomWith = (windows: Win[], goal?: number): Room => ({
  ...SIZE,
  windows,
  ledges: ledgesOf(windows, SIZE),
  goal,
});
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Pets in one room that take turns, each looked at only when it has to be, as in `PetBody`. */
function crowd(count: number, seed: number, room: Room) {
  const random = dice(seed);
  const turns = new Turns();
  let [now, at] = [0, 0];
  const pets = Array.from({ length: count }, (_, i) => {
    const id = String(i);
    const pet = { due: 0, last: 0, body: undefined as Body | undefined, change: (_: (b: Body) => Body) => {} };
    const see = (does: (b: Body, r: Room) => Body) => {
      pet.body = does(pet.body!, { ...now_.room, ...turns.room(id) });
      pet.last = now;
      pet.due = now + (pet.body.does === 'air' ? 20 : lasts(pet.body, now));
      seat.sees(pet.body);
    };
    const move = () => see((b, r) => step(b, (now - pet.last) / 1000, now, r, false, random));
    const seat = turns.join(
      id,
      () => move(),
      () => {},
    );
    pet.body = born({ ...room, ...turns.room(id) });
    move();
    pet.change = (to) => {
      pet.body = to(pet.body!);
      move();
    };
    return { ...pet, get: () => pet, move, seat };
  });
  return {
    turns,
    pets,
    bodies: () => pets.map((p) => p.get().body!),
    change: (i: number, to: (b: Body) => Body) => pets[i]!.get().change(to),
    in: (r: Room) => {
      now_.room = r;
      turns.changed();
    },
    /** Every moment of the next seconds. */
    live(seconds: number, each: (all: Body[]) => void) {
      for (const end = at + seconds * 50; at < end; at++) {
        now = at * 20;
        for (const p of pets) if (now >= p.get().due) p.move();
        each(pets.map((p) => p.get().body!));
      }
    },
  };
}
const now_ = { room: roomWith([]) };
const clash = (all: Body[]) => {
  const still = all.filter(isStill);
  return still.some((b, i) => !isFree(b, still.slice(0, i)));
};

test('a place beside another pet is the nearest one, and a full edge has none', () => {
  const y = FLOOR.y;
  expect(freeOn(FLOOR, 300, [])).toBe(300);
  expect(freeOn(FLOOR, 300, [{ x: 330, y }])).toBe(330 - PET.width - 8);
  expect(freeOn(FLOOR, 0, [{ x: 20, y }])).toBe(20 + PET.width + 8);
  // On another height it is in nobody's way.
  expect(freeOn(FLOOR, 300, [{ x: 300, y: y - 200 }])).toBe(300);
  expect(freeOn({ ...FLOOR, from: 100, to: 150 }, 120, [{ x: 110, y }])).toBeNull();
});

test('four live together for minutes: one walks at a time, all get their turn, and none stands on another', () => {
  for (const seed of [3, 8, 21]) {
    now_.room = roomWith([{ id: 1, x: 200, y: 600, width: 500, height: 150 }]);
    const all = crowd(4, seed, now_.room);
    const walked = new Set<number>();
    all.live(300, (bodies) => {
      expect(bodies.filter((b) => b.does === 'walk').length).toBeLessThan(2);
      expect(clash(bodies)).toBe(false);
      for (const [i, b] of bodies.entries()) if (b.does === 'walk') walked.add(i);
    });
    expect(walked.size).toBe(4);
  }
});

test('all come to the window you stay in, one after the other, and stand side by side', () => {
  const room = roomWith([{ id: 1, x: 200, y: 600, width: 600, height: 150 }], 1);
  now_.room = room;
  const all = crowd(4, 5, room);
  const came = new Set<number>();
  all.live(60, (bodies) => {
    expect(clash(bodies)).toBe(false);
    for (const [i, b] of bodies.entries()) if (b.on === 'top 1' && b.went === 1) came.add(i);
  });
  expect(came.size).toBe(4);
});

test('a window that is dragged takes all on it along, and nobody hops for that', () => {
  const win = { id: 1, x: 100, y: 600, width: 600, height: 150 };
  now_.room = roomWith([win], 1);
  const all = crowd(3, 5, now_.room);
  const onIt = () => all.bodies().flatMap((b, i) => (b.on === 'top 1' && b.does === 'sit' ? [i] : []));
  for (let n = 0; n < 300 && onIt().length < 2; n++) all.live(0.1, () => {});
  const from = all.bodies();
  const on = onIt();
  expect(on.length).toBeGreaterThan(1);
  all.in(roomWith([{ ...win, x: 190, y: 560 }], 1));
  for (const i of on) expect(all.bodies()[i]).toMatchObject({ x: from[i]!.x + 90, y: 560, does: from[i]!.does });
});

test('a window that gets too small for all leaves none on top of another', () => {
  const win = { id: 1, x: 100, y: 600, width: 600, height: 150 };
  now_.room = roomWith([win], 1);
  const all = crowd(4, 5, now_.room);
  all.live(30, () => {});
  all.in(roomWith([{ ...win, width: 180 }], 1));
  all.live(10, (bodies) => expect(clash(bodies)).toBe(false));
});

test('dropped onto another pet it bounces off and stands beside it, also when it stays put', () => {
  const room = roomWith([]);
  const sits: Body = { ...born(room), x: 400, until: Infinity };
  let b: Body = letGo({ ...born(room), x: 410, y: 500 });
  for (let t = 0; t < 200; t++) {
    b = step(b, 0.02, t * 20, { ...room, others: [sits] }, true);
    if (isStill(b)) expect(isFree(b, [sits])).toBe(true);
  }
  expect(b.y).toBe(SIZE.height);
  expect(Math.abs(b.x - 400 - PET.width - 8)).toBeLessThan(3);
});

test('one that hopped aside passes its turn on after its next sit', () => {
  now_.room = roomWith([]);
  const all = crowd(4, 3, now_.room);
  let turn = '';
  let since = 0;
  let longest = 0;
  for (let n = 0; n < 60; n++) {
    // Another one each time is dropped onto its neighbour.
    const { x } = all.bodies()[(n + 1) % 4]!;
    all.change(n % 4, (b) => letGo({ ...b, x, y: 600 }));
    all.live(10, () => {
      const now = String([0, 1, 2, 3].find((id) => !all.turns.room(String(id)).waits));
      if (now !== turn) [turn, since] = [now, 0];
      longest = Math.max(longest, ++since / 50);
    });
  }
  expect(longest).toBeLessThan(30);
});

test('where one jumps up, nobody else lands meanwhile', () => {
  const room = roomWith([]);
  const up = step(hop({ ...born(room), x: 400 }), 0.02, 0, room);
  const next = appear({ ...born(room), x: 400 }, { ...room, others: [up] });
  expect(isFree(next, [{ x: 400, y: SIZE.height }])).toBe(true);
});

test('with less motion they appear side by side in the window you stay in, or inside it when its edge is full', () => {
  const room = roomWith([{ id: 1, x: 200, y: 400, width: 290, height: 80 }], 1);
  const all: Body[] = [];
  for (let n = 0; n < 4; n++) all.push(appear(born({ ...room, others: all }), { ...room, others: all }));
  expect(clash(all)).toBe(false);
  expect(all.map((b) => b.on)).toEqual(['top 1', 'top 1', 'top 1', 'in 1']);
});

test('alone it never waits for a turn, and one that goes home passes its turn on', () => {
  const turns = new Turns();
  const first = turns.join(
    'a',
    () => {},
    () => {},
  );
  expect(turns.room('a')).toEqual({ others: [], waits: false });
  first.sees(born(SIZE));
  first.sees({ ...born(SIZE), until: 9 });
  expect(turns.room('a').waits).toBe(false);
  turns.join(
    'b',
    () => {},
    () => {},
  );
  expect(turns.room('b').waits).toBe(true);
  first.leave();
  expect(turns.room('b')).toEqual({ others: [], waits: false });
});

test('a pet that is gone does not come along', () => {
  expect(cleanAlong([2, 99, 2, 'x', 1, 3], STARTERS)).toEqual([2, 2, 1, 3]);
  for (const wrong of [null, undefined, 'x', {}]) expect(cleanAlong(wrong, STARTERS)).toEqual([]);
});

test('on the desktop every look is checked again, and the same pet twice keeps two names', () => {
  const [kopi, mochi, bolt] = STARTERS as [object, object, object];
  const names = (first: unknown, others: unknown) => company(first, others).map((p) => `${p.id} ${p.look.name}`);
  expect(names(kopi, [mochi, kopi])).toEqual(['1-1 Kopi', '2-1 Mochi', '1-2 Kopi']);
  // Another first one is the same pets again.
  expect(names(mochi, [kopi, kopi])).toEqual(['2-1 Mochi', '1-1 Kopi', '1-2 Kopi']);
  expect(names(kopi, [{ name: '<b>', kind: 'parts' }, bolt])).toEqual(['1-1 Kopi', '3-1 Bolt']);
  expect(names(null, 'x')).toEqual(['0-1 Kopi']);
});

test('no number of pets is too many, on the desktop, in a workspace and in its words', () => {
  const kopi = STARTERS[0]!;
  const many = Array.from({ length: 40 }, () => kopi);
  expect(company(kopi, many)).toHaveLength(41);
  expect(cleanAlong(Array(40).fill(1), STARTERS)).toHaveLength(40);
  const shared = fromCode(toCode({ name: 'Zoo', pets: { shown: true, out: true, looks: many } }));
  expect(shared?.pets?.looks).toHaveLength(40);
  expect(words(shared!)).toEqual(['Kopi, Kopi, Kopi, Kopi and 36 more, out on the desktop']);
  const four = { ...shared!.pets!, looks: many.slice(0, 4) };
  expect(words({ name: 'Zoo', pets: four })).toEqual(['Kopi, Kopi, Kopi, Kopi, out on the desktop']);
});

test('more pets than the floor has room for spread over it, and none starts on the spot of another', () => {
  const room = { ...SIZE, windows: [], ledges: [] };
  const others: Body[] = [];
  // 14 have room beside each other.
  for (let n = 0; n < 25; n++) others.push(born({ ...room, others }));
  const xs = others.map((b) => b.x).sort((a, b) => a - b);
  for (const [i, x] of xs.slice(1).entries()) expect(x - xs[i]!).toBeGreaterThan(20);
  expect(xs[0]).toBeGreaterThanOrEqual(FLOOR.from);
  expect(xs.at(-1)).toBeLessThanOrEqual(FLOOR.to);
});

test('a crowd takes turns too: one walks at a time, and all of them get to', () => {
  now_.room = roomWith([{ id: 1, x: 200, y: 600, width: 500, height: 150 }]);
  const all = crowd(20, 3, now_.room);
  const walked = new Set<number>();
  all.live(900, (bodies) => {
    expect(bodies.filter((b) => b.does === 'walk').length).toBeLessThan(2);
    for (const [i, b] of bodies.entries()) if (b.does === 'walk') walked.add(i);
  });
  expect(walked.size).toBe(20);
});
