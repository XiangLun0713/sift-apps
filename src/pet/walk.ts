/** What a pet is doing. `air` is a hop or a fall, `held` is in your hand. */
export type Does = 'walk' | 'sit' | 'sleep' | 'wave' | 'air' | 'held';
/** `x` is its left side and `y` its feet, from the top left of the room. */
export type Body = { x: number; y: number; vx: number; vy: number; way: 1 | -1; does: Does; until: number };
/** The floor is the lower edge. */
export type Room = { width: number; height: number };

export const PET = { width: 80, height: 63 };
const FALL = 1500;
const PACE = 46;
const THROW = 500;

export const born = (room: Room): Body => ({ x: 20, y: room.height, vx: 0, vy: 0, way: 1, does: 'sit', until: 0 });
/** These stand still, so nothing has to be drawn until their time is over. */
export const isStill = ({ does }: Body) => does === 'sit' || does === 'sleep' || does === 'wave';

const inside = (b: Body, room: Room) => Math.max(0, Math.min(room.width - PET.width, b.x));
const doing = (b: Body, does: Does, now: number, seconds: number): Body => ({
  ...b,
  does,
  until: now + seconds * 1000,
});

/** What to do next. One that stays put only sits and sleeps. */
function next(b: Body, now: number, stays: boolean, random: () => number): Body {
  const [r, more] = [random(), random()];
  if (stays) return doing(b, r < 0.6 ? 'sit' : 'sleep', now, 5 + more * 5);
  if (r < 0.6) return doing({ ...b, way: random() < 0.45 ? (-b.way as 1 | -1) : b.way }, 'walk', now, 3 + more * 5);
  if (r < 0.8) return doing(b, 'sit', now, 2 + more * 3);
  return r < 0.9 ? doing(b, 'wave', now, 1.6) : doing(b, 'sleep', now, 6);
}

/** The pet a moment later. `dt` is in seconds, `now` in milliseconds. */
export function step(b: Body, dt: number, now: number, room: Room, stays = false, random = Math.random): Body {
  if (b.does === 'held') return b;
  if (b.does === 'air') {
    const vy = b.vy + FALL * dt;
    const fell = { ...b, vy, y: b.y + vy * dt, vx: b.vx * 0.98 };
    const x = inside({ ...fell, x: b.x + b.vx * dt }, room);
    return vy > 0 && fell.y >= room.height
      ? doing({ ...fell, x, y: room.height, vx: 0, vy: 0 }, 'sit', now, 0.7)
      : { ...fell, x };
  }
  const there = { ...b, y: room.height, x: inside(b, room) };
  if (now >= b.until || (stays && b.does === 'walk')) return next(there, now, stays, random);
  if (b.does !== 'walk') return there;
  const x = inside({ ...there, x: there.x + b.way * PACE * dt }, room);
  if (x <= 0) return { ...there, x, way: 1 };
  return x >= room.width - PET.width ? { ...there, x, way: -1 } : { ...there, x };
}

export const hop = (b: Body): Body => (b.does === 'held' ? b : { ...b, does: 'air', vy: -300, vx: 0 });
export const wave = (b: Body, now: number): Body => (b.does === 'held' ? b : doing(b, 'wave', now, 3));
/** In your hand: the middle of its back is at the pointer. */
export function hold(b: Body, x: number, y: number): Body {
  const left = x - PET.width / 2;
  const by = left - b.x;
  return {
    ...b,
    x: left,
    y: y + PET.height * 0.3,
    vx: by * 14,
    way: Math.abs(by) > 1 ? (by > 0 ? 1 : -1) : b.way,
    does: 'held',
  };
}
export const letGo = (b: Body): Body => ({
  ...b,
  does: 'air',
  vy: 0,
  vx: Math.max(-THROW, Math.min(THROW, b.vx)),
});
