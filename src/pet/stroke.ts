/** A hand that goes to and fro. `from` is where it last turned or got further, `at` is when, in milliseconds. */
export type Stroke = { from: number; way: number; turns: number; at: number };
export const NO_STROKE: Stroke = { from: 0, way: 0, turns: 0, at: -Infinity };

const FAR = 8;
const PAUSE = 500;
const TURNS = 3;

/** The hand is at `x` now. One that only passes over the pet never turns, and one that rests starts again. */
export function stroke(was: Stroke, x: number, now: number): Stroke {
  if (now - was.at > PAUSE) return { from: x, way: 0, turns: 0, at: now };
  const moved = x - was.from;
  if (Math.abs(moved) < FAR) return was;
  const way = Math.sign(moved);
  return { from: x, way, turns: was.turns + (was.way && way !== was.way ? 1 : 0), at: now };
}
export const isStroked = ({ turns }: Stroke) => turns >= TURNS;
