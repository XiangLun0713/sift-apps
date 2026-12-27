export type Point = readonly [x: number, y: number];
/** Whether the pet gets the mouse. `over` is whether the pointer was on it at the last look. */
export type Taking = { at: Point; over: boolean; takes: boolean };
export const LET_GO: Taking = { at: [0, 0], over: false, takes: false };

/**
 * The pet gets a press only when you went to it. One that walked under a pointer that lay still gets nothing until
 * the pointer has left, or it would catch the press you meant for the app below.
 */
export function look(was: Taking, at: Point, over: boolean, pressed: boolean): Taking {
  if (pressed && was.takes) return { at, over: true, takes: true };
  if (!over) return { at, over, takes: false };
  if (was.over) return { at, over, takes: was.takes };
  const moved = Math.hypot(at[0] - was.at[0], at[1] - was.at[1]) > 1;
  return { at, over, takes: moved };
}
