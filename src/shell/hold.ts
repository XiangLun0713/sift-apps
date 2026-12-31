import type { Risk } from '../risk';

/** Until the risk is known, or while code is not opened, it counts as high. */
const levelOf = (risk: Risk | null, unopened: boolean): Risk => (unopened ? 'high' : (risk ?? 'high'));
/** What you skip makes the hold longer, up to this much when you have seen nothing. */
const SKIPPED = 1_500;
/** How long to hold before an approval counts, in milliseconds. A tap is only for a low risk of which you have seen all there is to read. `skips` is the part you have not seen, from 0 to 1. */
export function holdFor(risk: Risk | null, unopened = false, skips = 0) {
  const ms = { low: 0, medium: 700, high: 1500 }[levelOf(risk, unopened)];
  return skips > 0 ? Math.round(Math.max(ms, 700) + SKIPPED * Math.min(skips, 1)) : ms;
}
/** Whether the first press only shows what you skip. Lower ones show it while the button fills. */
export const looksFirst = (risk: Risk | null) => levelOf(risk, false) === 'high';

/** A press this soon after a decision, in milliseconds, is still the same one. A Mac takes two clicks as a double-click for about half as long, and some hands are slower. */
const SAME_PRESS = 1_000;
/** Whether what a press opened came up so short ago that the next press belongs to it. */
export const isSame = (at: number, now: number) => now - at < SAME_PRESS;
/** Whether a press on this PR is only the rest of the one that decided about another. */
export const isSecond = (sent: { pr: string; at: number }, pr: string, now: number) =>
  sent.pr !== '' && sent.pr !== pr && now - sent.at < SAME_PRESS;
