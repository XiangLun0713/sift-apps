import type { Point } from './take';

/** Calls back with where the pointer is, from the top left of the window. Gives back what ends it. */
export type Watch = (see: (at: Point) => void) => () => void;
export const watchMouse: Watch = (see) => {
  const move = (e: PointerEvent) => see([e.clientX, e.clientY]);
  addEventListener('pointermove', move);
  return () => removeEventListener('pointermove', move);
};

/** From this far on its eyes are turned as far as they go. */
const FULL = 140;
/** Which way to look from `eyes` to see `at`, each part from -1 to 1. */
export function gaze(eyes: Point, at: Point): Point {
  const [x, y] = [at[0] - eyes[0], at[1] - eyes[1]];
  const far = Math.max(FULL, Math.hypot(x, y));
  return [x / far, y / far];
}
