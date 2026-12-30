import { fixer } from '../ai/services';
import type { Pr } from '../model';
import { DAY, daysOf, type Does, isLookedAt, late, moveOf, names } from './move';

/** When you last nudged for each of your PRs, by key. */
export type Nudged = Record<string, number>;
/** The next step on a PR of yours, now. `name` is the button that does it, and `to` the PR it goes to. */
export type Step = { says: string; name?: string; does?: Does; to?: string };

const NAMES: Partial<Record<Does, string>> = {
  log: 'Open the log',
  changes: 'Go to the comments',
  ask: 'Ask a reviewer',
};
const nameOf = (does: Does) => (does === 'fix' ? `Fix in ${fixer()}` : NAMES[does]);
const number = (key: string) => `#${key.split('#')[1]}`;

/** Your PRs under this one, from the nearest down. Branches that point at each other do not hang. */
function under(p: Pr, mine: Pr[]): Pr[] {
  const seen = [p];
  for (let at: Pr | undefined = p; at;) {
    const { parent }: Pr = at;
    at = parent ? mine.find((x) => x.key === parent && !seen.includes(x)) : undefined;
    if (at) seen.push(at);
  }
  return seen.slice(1);
}
/** How many of your PRs sit on this one, also further up. */
export const above = (p: Pr, mine: Pr[]) => mine.filter((x) => under(x, mine).some((u) => u.key === p.key)).length;

/**
 * What to do now. It is the move, and for a PR that waits it also knows the time: after a day a nudge, after a nudge a
 * day of rest, and then someone else. A stack is read from the bottom, so there the lowest one that waits comes first.
 */
export function stepOf(p: Pr, mine: Pr[], now: number, nudged: Nudged): Step {
  const { group, step, does } = moveOf(p);
  if (group !== 'reviewer' || !p.own) {
    if (does === 'below') return { says: step, does, to: p.parent!, name: `Go to ${number(p.parent!)}` };
    if (does === 'reply') return { says: step, does, name: step };
    // The names of these two depend on what it is now, a draft or in a queue.
    return { says: step, ...(does && { does }), ...(does && nameOf(does) && { name: nameOf(does) }) };
  }
  const slow = late(p.raw, now);
  const [first] = slow;
  if (!first) return { says: step };
  const lowest = under(p, mine).findLast((x) => x.own && moveOf(x).group === 'reviewer');
  if (lowest) {
    const says = `${step}, who will start with ${number(lowest.key)} under it`;
    const there = stepOf(lowest, [], now, nudged).does;
    return there ? { says, does: 'below', to: lowest.key, name: `Go to ${number(lowest.key)}` } : { says };
  }
  const who = names(slow.map((w) => w.who));
  const days = daysOf(first.since, now);
  const at = nudged[p.key] ?? 0;
  // Asked again since, so that nudge was about something else.
  if (at <= first.since)
    return {
      says: `${step}, ${days}${isLookedAt(p.raw) ? '' : ' without a first look'}`,
      does: 'nudge',
      name: `Nudge ${who}`,
    };
  if (now - at < DAY) return { says: `Nudged today. ${step}` };
  return { says: `Nudged ${daysOf(at, now)} ago. ${step}`, does: 'ask', name: 'Ask someone else' };
}

const KEPT = 60 * 864e5;
/** Without those that are too old to matter. */
export const fresh = (nudged: Nudged, now: number): Nudged =>
  Object.fromEntries(Object.entries(nudged).filter(([, at]) => now - at < KEPT));
