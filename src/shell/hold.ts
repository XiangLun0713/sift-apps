import type { Risk } from '../risk';

/** How long to hold before an approval counts, in milliseconds. Until the risk is known, or while code is not opened, it counts as high. */
export const holdFor = (risk: Risk | null, unopened = false) =>
  ({ low: 0, medium: 700, high: 1500 })[unopened ? 'high' : (risk ?? 'high')];

/** A press this soon after a decision, in milliseconds, is still the same one. A Mac takes two clicks as a double-click for about half as long, and some hands are slower. */
const SAME_PRESS = 1_000;
/** Whether a press on this PR is only the rest of the one that decided about another. */
export const isSecond = (sent: { pr: string; at: number }, pr: string, now: number) =>
  sent.pr !== '' && sent.pr !== pr && now - sent.at < SAME_PRESS;

/** How long everything waits before GitHub hears of it, in milliseconds. */
export const UNDO_MS = 5_000;
