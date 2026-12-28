export type Point = readonly [x: number, y: number];
/**
 * Whether the pet gets the mouse. `over` is whether the pointer was on it at the last look, and `back` for how many
 * more looks it may come back under a pointer that it hopped away from. `carried` is from when you pick it up until it
 * has landed.
 */
export type Taking = { at: Point; over: boolean; takes: boolean; back: number; carried: boolean };
export const LET_GO: Taking = { at: [0, 0], over: false, takes: false, back: 0, carried: false };
/** Longer than a hop, and too short to walk away and return. */
const HOP = 10;

/** How often it looks where the pointer is. Often enough to be ready before you press. */
export const LOOKS = 80;
/** Far away it looks less often, because each look wakes all of Sift. But always before the pointer can be there. */
export const FAR = 250;
/** Pixels in a millisecond. Hardly anyone moves a pointer faster. */
const FASTEST = 5;
/** The same while the pointer moves this near to it, in pixels, so that a quick press is not too early. */
const SOON = 20;
const NEAR = 120;

/** How long it can wait until the next look, for a pointer this far away. */
export const nextLook = (far: number, moves: boolean, pressed: boolean) => {
  if (moves && far < NEAR) return SOON;
  return pressed ? LOOKS : Math.min(FAR, Math.max(LOOKS, far / FASTEST));
};

/** What it sees at one look. `speaks` is whether its words show, and then it stands still. `falls` is while in the air. */
export type Seen = { at: Point; over: boolean; pressed: boolean; speaks: boolean; falls: boolean };

export const hasMoved = (from: Point, to: Point) => Math.hypot(to[0] - from[0], to[1] - from[1]) > 1;

/**
 * The pet gets a press only when you went to it. One that walked under a pointer that lay still gets nothing until
 * the pointer has left, or it would catch the press you meant for the app below. While it speaks it does not walk, so
 * a pointer that moves on it or on its words was moved by you. One that you drop is still yours where it lands.
 */
export function look(was: Taking, { at, over, pressed, speaks, falls }: Seen): Taking {
  const moved = hasMoved(was.at, at);
  if (pressed && was.takes) return { at, over: true, takes: true, back: 0, carried: was.carried || moved };
  const carried = was.carried && falls;
  // It hops when you press it. The pointer lies still meanwhile, so the pet left and you did not.
  if (!over) return { at, over, takes: false, back: was.takes && !moved ? HOP : Math.max(0, was.back - 1), carried };
  const came = moved && (!was.over || speaks);
  return { at, over, takes: was.takes || came || was.back > 0 || was.carried, back: 0, carried };
}
