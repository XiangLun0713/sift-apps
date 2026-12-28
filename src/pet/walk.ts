import {
  clamp,
  floorOf,
  type Hop,
  idOf,
  isOver,
  type Ledge,
  nearest,
  nextTo,
  PET,
  type Place,
  route,
  type Win,
} from './ground';

/** What a pet is doing. `air` is a hop, a jump or a fall, `held` is in your hand, `happy` is after you stroked it. */
export const DOES = ['walk', 'sit', 'yawn', 'sleep', 'wake', 'wave', 'happy', 'air', 'land', 'dizzy', 'held'] as const;
export type Does = (typeof DOES)[number];
/** `x` is its left side and `y` its feet, from the top left of the room. */
export type Body = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  way: 1 | -1;
  /** Where this walk ends. Between now and then nothing has to be worked out, because its pace, `vx`, stays the same. */
  end?: number;
  does: Does;
  until: number;
  /** Where it stands, or stood last. */
  on: Place;
  /** The window it stands on, as it was at the last look. When that moves, the pet moves along. */
  by?: Win;
  /** Where a jump goes. A hop or a fall ends on whatever is below. */
  to?: Place;
  /** A place next door that it wants to see. */
  aim?: Place;
  /** The window it was called to last and reached. It is free to leave again. */
  went?: number;
  /** Until when it gets out of the way of the pointer. */
  shy?: number;
};
/** The floor is the lower edge. Only a room on the desktop has windows in it. */
export type Room = {
  width: number;
  height: number;
  windows?: Win[];
  /** The edges of those windows. */
  ledges?: Ledge[];
  /** The window you stay in. */
  goal?: number;
  pointer?: readonly [x: number, y: number];
  /** You are on another screen, and the pet walks there. */
  quiet?: boolean;
};

const FALL = 1500;
const PACE = 46;
/** With somewhere to be. */
const BRISK = 100;
const THROW = 500;
/** Falling onto something faster than this makes it dizzy. In pixels a second, about 130 pixels of falling. */
const HARD = 620;
/** How far over the edge a jump goes. */
const OVER = 24;
const SHY = 110;
/** So long does it walk away, and only then it looks again. */
const SHY_FOR = 1800;

export const born = (room: Room): Body => ({
  ...{ x: 20, y: room.height, vx: 0, vy: 0, way: 1 },
  ...{ does: 'sit', until: 0, on: 'floor' },
});
/** These stand still, so nothing has to be drawn until their time is over. */
export const isStill = ({ does }: Body) => does !== 'walk' && does !== 'air' && does !== 'held';
/** Whatever else happens, it finishes these first. */
const isBusy = ({ does, until }: Body, now: number) =>
  now < until && (does === 'happy' || does === 'land' || does === 'dizzy' || does === 'wake');
/** In front of your work, where it is half see-through. */
export const isInTheWay = (b: Body, room: Room) =>
  b.does !== 'air' && b.does !== 'held' && isOver(b.on, b.x, b.y, room.windows ?? []);

/** A walk that went on for `dt` seconds. The picture glides by itself, and this is where it is by now. */
export function walked(b: Body, dt: number): Body {
  if (b.does !== 'walk' || b.end === undefined) return b;
  const x = b.x + b.vx * dt;
  return { ...b, x: b.vx < 0 ? Math.max(b.end, x) : Math.min(b.end, x) };
}
/** Milliseconds until something changes by itself: it arrives, or its time is over. */
export const lasts = (b: Body, now: number) => {
  const there = b.does === 'walk' && b.vx ? (((b.end ?? b.x) - b.x) / b.vx) * 1000 : Infinity;
  // Whole ones, because a timer for a part of one can come back before anything changed.
  return Math.max(0, Math.ceil(Math.min(b.until - now, there)));
};

const allOf = (room: Room) => [floorOf(room), ...(room.ledges ?? [])];
const doing = (b: Body, does: Does, now: number, seconds: number): Body => ({
  ...b,
  does,
  until: now + seconds * 1000,
});
const land = (b: Body, ledge: Ledge, room: Room): Body => ({
  ...b,
  ...{ x: clamp(b.x, ledge.from, ledge.to), y: ledge.y, vx: 0, vy: 0, on: ledge.place },
  by: room.windows?.find((w) => w.id === idOf(ledge.place)),
});

/** What to do next. One that stays put only sits and sleeps. */
function next(b: Body, now: number, stays: boolean, random: () => number, doors: Place[]): Body {
  if (b.does === 'land') return doing(b, 'sit', now, b.to ? 0 : 0.7);
  const [r, more] = [random(), random()];
  if (b.does === 'yawn') return doing(b, 'sleep', now, 7 + more * 5);
  if (stays) return doing(b, r < 0.6 ? 'sit' : 'sleep', now, 5 + more * 5);
  if (doors.length && r < 0.2) return { ...b, aim: doors[Math.floor(more * doors.length)] };
  if (r < 0.6) return doing({ ...b, way: random() < 0.45 ? (-b.way as 1 | -1) : b.way }, 'walk', now, 3 + more * 5);
  if (r < 0.8) return doing(b, 'sit', now, 2 + more * 3);
  return r < 0.9 ? doing(b, 'wave', now, 1.6) : doing(b, 'sleep', now, 6);
}

function fly(b: Body, dt: number, now: number, room: Room): Body {
  const vy = b.vy + FALL * dt;
  const y = b.y + b.vy * dt + (FALL * dt * dt) / 2;
  const x = clamp(b.x + b.vx * dt, 0, Math.max(0, room.width - PET.width));
  const flown = { ...b, x, y, vy, vx: b.to ? b.vx : b.vx * 0.98 };
  if (vy <= 0) return flown;
  const all = allOf(room);
  const half = PET.width / 2;
  const met = all.filter((l) => b.y <= l.y + 1 && y >= l.y && x >= l.from - half && x <= l.to + half);
  // A window that went away or up in the middle of a jump can't be reached any more, and then anything below will do.
  const heads = !!b.to && all.some((l) => l.place === b.to && l.y >= b.y - 1);
  const [first] = met.filter((l) => !heads || l.place === b.to).sort((l, m) => l.y - m.y);
  const ledge = first ?? (y >= room.height ? all[0] : undefined);
  if (!ledge) return heads ? flown : { ...flown, to: undefined };
  const down = land(flown, ledge, room);
  // A jump was meant to end here, however far down that is.
  return !b.to && vy > HARD ? doing(down, 'dizzy', now, 2.2) : doing(down, 'land', now, 0.42);
}

/** Moves along with its window, and stays on the edge when that changes its size. Null when the edge is gone. */
function carry(b: Body, room: Room): [Body, Ledge] | null {
  const win = room.windows?.find((w) => w.id === idOf(b.on));
  const same = win?.width === b.by?.width;
  const x = win && b.by && same ? b.x + win.x - b.by.x : b.x;
  const near = nearest(allOf(room), b.on, x);
  if (!near || (b.on !== 'floor' && same && near.off > PET.width)) return null;
  return [land({ ...b, x }, near.ledge, room), near.ledge];
}

/** The first jump on the way to where it wants to be, or that it is there. */
function trip(b: Body, room: Room, ledge: Ledge): Hop | 'there' | null {
  const { goal } = room;
  const called = goal !== undefined && b.went !== goal;
  const places: Place[] = called ? [`top ${goal}`, `in ${goal}`] : b.aim ? [b.aim] : [];
  for (const place of places) {
    const hops = route(allOf(room), ledge, b.x, place);
    if (hops) return hops[0] ?? 'there';
  }
  return null;
}

function jump(b: Body, { ledge, x }: Hop): Body {
  const up = Math.max(0, b.y - ledge.y) + OVER;
  const vy = -Math.sqrt(2 * FALL * up);
  const seconds = -vy / FALL + Math.sqrt((2 * (up + ledge.y - b.y)) / FALL);
  return { ...b, does: 'air', vy, vx: (x - b.x) / seconds, to: ledge.place };
}

function go(b: Body, hop: Hop, now: number): Body {
  const off = hop.from - b.x;
  const near = Math.abs(off) <= 0.5;
  // The floor and the foot of a window in full screen are one line.
  if (near && Math.abs(hop.ledge.y - b.y) < 1 && hop.x === hop.from) return { ...b, x: hop.x, on: hop.ledge.place };
  if (near) return jump({ ...b, x: hop.from, way: way(hop.x - hop.from, b.way) }, hop);
  const to = Math.sign(off) as 1 | -1;
  return { ...doing(b, 'walk', now, 1), to: undefined, way: way(off, b.way), vx: to * BRISK, end: hop.from };
}
const way = (by: number, was: 1 | -1) => (Math.abs(by) < 1 ? was : by > 0 ? 1 : -1);

/** Walks on to the end of the ledge that it faces. */
const stroll = (b: Body, pace: number, ledge: Ledge): Body => ({
  ...b,
  ...{ does: 'walk', vx: b.way * pace, end: b.way < 0 ? ledge.from : ledge.to },
});

/** Turns it away from a pointer that comes near while it stands in front of your work. */
function shyAway(b: Body, now: number, room: Room, ledge: Ledge): Body | null {
  if (!room.pointer || !isInTheWay(b, room)) return null;
  const [px, py] = room.pointer;
  const off = b.x + PET.width / 2 - px;
  if (Math.abs(off) > SHY || py < b.y - PET.height - SHY / 2 || py > b.y + SHY / 2) return null;
  const space = { 1: ledge.to - b.x, [-1]: b.x - ledge.from };
  if (Math.max(space[1]!, space[-1]!) < PET.width) return null;
  // In a corner it goes past the pointer.
  const away = off >= 0 ? 1 : -1;
  const to = space[away]! < PET.width ? (-away as 1 | -1) : away;
  return { ...stroll({ ...b, way: to }, BRISK, ledge), until: now + SHY_FOR, shy: now + SHY_FOR };
}

/** The pet a moment later. `dt` is in seconds, `now` in milliseconds. */
export function step(b: Body, dt: number, now: number, room: Room, stays = false, random = Math.random): Body {
  if (b.does === 'held') return b;
  if (b.does === 'air') return fly(b, dt, now, room);
  const carried = carry(walked(b, dt), room);
  if (!carried) return { ...b, does: 'air', vx: 0, vy: 0, to: undefined };
  const [there, ledge] = carried;
  if (isBusy(b, now)) return there;
  const still = stays || !!room.quiet;
  const shy = now < (b.shy ?? 0);
  const away = still || shy ? null : shyAway(there, now, room, ledge);
  if (away) return away;
  if (!still && !shy) {
    const hop = trip(there, room, ledge);
    if (hop === 'there') return { ...doing(there, 'sit', now, 1), went: room.goal, aim: undefined, to: undefined };
    if (hop) return go(there, hop, now);
  }
  if (now >= b.until || (still && b.does === 'walk')) {
    const then = next({ ...there, aim: undefined }, now, still, random, nextTo(allOf(room), ledge, there.x));
    return then.does === 'walk' ? stroll(then, PACE, ledge) : then;
  }
  if (b.does !== 'walk') return there;
  const wall = there.x <= ledge.from ? 1 : there.x >= ledge.to ? -1 : b.way;
  return stroll({ ...there, way: wall }, shy ? BRISK : PACE, ledge);
}

/** With less motion it does not walk or jump. It sits where it is, or appears in the window you stay in. */
export function appear(b: Body, room: Room, stays = false): Body {
  if (b.does === 'held') return b;
  const sits: Body = { ...b, does: 'sit', until: 0, to: undefined };
  const all = allOf(room);
  if (!stays && !room.quiet && room.goal !== undefined && b.went !== room.goal)
    for (const place of [`top ${room.goal}`, `in ${room.goal}`] as Place[]) {
      const near = nearest(all, place, b.x);
      if (near) return { ...land(sits, near.ledge, room), went: room.goal };
    }
  const carried = b.does === 'air' ? null : carry(sits, room);
  if (carried) return carried[0];
  const below = all.filter((l) => l.y >= b.y && b.x >= l.from && b.x <= l.to).sort((l, m) => l.y - m.y);
  return land(sits, below[0] ?? all[0]!, room);
}

/** Puts a yawn before every sleep and a stretch after it, but not into a fall. The classic pets have neither. */
export function drowsy(was: Body, b: Body, now: number): Body {
  if (b.does === 'sleep' && was.does !== 'sleep' && was.does !== 'yawn') return doing(b, 'yawn', now, 1.8);
  return was.does === 'sleep' && b.does !== 'sleep' && b.does !== 'air' ? doing(b, 'wake', now, 1.1) : b;
}

export const hop = (b: Body): Body =>
  b.does === 'held' ? b : { ...b, does: 'air', vy: -300, vx: 0, to: undefined, aim: undefined };
export const please = (b: Body, now: number): Body =>
  b.does === 'held' || b.does === 'air' ? b : doing(b, 'happy', now, 2.4);
export const wave = (b: Body, now: number): Body =>
  b.does === 'held' || b.does === 'air' ? b : doing(b, 'wave', now, 3);
/** In your hand: the middle of its back is at the pointer. */
export function hold(b: Body, x: number, y: number): Body {
  const left = x - PET.width / 2;
  const by = left - b.x;
  return {
    ...b,
    x: left,
    y: y + PET.height * 0.3,
    vx: by * 14,
    way: way(by, b.way),
    does: 'held',
  };
}
/** Where you put it down, it stays for now. */
export const letGo = (b: Body, goal?: number): Body => ({
  ...b,
  ...{ does: 'air', vy: 0, vx: clamp(b.vx, -THROW, THROW) },
  ...{ to: undefined, aim: undefined, went: goal },
});
