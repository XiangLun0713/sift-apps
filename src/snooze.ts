import type { Item } from './groups';

/** Until a time, or until the PR has another commit than this one. */
export type Snooze = { until: number } | { commit: string };
export type Snoozes = Record<string, Snooze>;

/** The next working day at 08:00. */
export function nextMorning(now: Date): Date {
  const d = new Date(now);
  d.setHours(8, 0, 0, 0);
  do d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return d;
}
const day = (at: Date, now: Date) =>
  Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5) === 1
    ? 'tomorrow'
    : at.toLocaleDateString('en-GB', { weekday: 'long' });
export const whenWords = (now: Date) => day(nextMorning(now), now);
export const untilWords = (s: Snooze, now: Date) =>
  'commit' in s ? 'until a push' : `until ${day(new Date(s.until), now)}`;

const asleep = (s: Snooze | undefined, commit: string, now: number) =>
  !!s && ('commit' in s ? s.commit === commit : s.until > now);
/** A stack sleeps as one, and wakes when any of its PRs does. */
export const sleeps = (i: Item, all: Snoozes, now: number) =>
  i.prs.every((p) => asleep(all[p.key], p.raw.headRefOid, now));
export const settle = (items: Item[], all: Snoozes, now: number): Item[] =>
  items.map((i) => (sleeps(i, all, now) ? { ...i, group: 'later' } : i));
/** Forgets what has ended, so the list does not grow for ever. */
export const tidy = (all: Snoozes, now: number): Snoozes =>
  Object.fromEntries(Object.entries(all).filter(([, s]) => 'commit' in s || s.until > now));
