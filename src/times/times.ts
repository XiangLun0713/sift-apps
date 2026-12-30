/** Minutes from one check to the next, by day from Monday and by hour. 0 is an hour without checks. */
export type Week = number[][];
export type Quick = {
  /** Whether the week comes from this. If not, you set the hours in the table. */
  on: boolean;
  days: 'all' | 'weekdays';
  /** Full hours. `to` is the first hour that no longer counts, so 24 is midnight. */
  from: number;
  to: number;
  every: number;
  /** For all other hours. 0 is off. */
  rest: number;
};
/** What makes Sift check by itself: the week, you coming back to its window, or nothing. */
export type By = 'schedule' | 'back' | 'off';
/** The same fields as `Times` in Rust, which never reads `quick`. */
export type Times = {
  /** The rest stays as it was while this is not the schedule, for the way back. */
  by: By;
  quick: unknown;
  week: Week;
  /** The fewest minutes while the window is out of sight. Null means the same as in sight, and 0 no checks. */
  away: number | null;
  /** The fewest minutes from the last check to one because you came back. */
  fresh: number;
};

export const MOST = 720;
/** What `fresh` is until you choose. */
export const FRESH = 5;
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const HOURS = Array.from({ length: 24 }, (_, h) => h);
export const START: Quick = { on: true, days: 'all', from: 0, to: 24, every: 5, rest: 0 };
export const hourName = (h: number) => `${String(h).padStart(2, '0')}:00`;

const counts = (q: Quick, day: number, hour: number) => (q.days === 'all' || day < 5) && hour >= q.from && hour < q.to;
export const weekOf = (q: Quick): Week =>
  DAYS.map((_, day) => HOURS.map((hour) => (counts(q, day, hour) ? q.every : q.rest)));
/** Whether there are hours that the choice for the others is about. */
export const hasRest = (q: Quick) => q.days !== 'all' || q.from > 0 || q.to < 24;
export const sameWeek = (a: Week, b: Week) => JSON.stringify(a) === JSON.stringify(b);

const whole = (v: unknown, least: number, most: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= least && v <= most;
/** Only the fields that a quick choice has, or null when one of them cannot be. */
function toQuick(raw: unknown): Quick | null {
  const q = raw as Quick | null;
  const good =
    q &&
    (q.days === 'all' || q.days === 'weekdays') &&
    whole(q.from, 0, 23) &&
    whole(q.to, q.from + 1, 24) &&
    whole(q.every, 1, MOST) &&
    whole(q.rest, 0, MOST);
  return good ? { on: q.on === true, days: q.days, from: q.from, to: q.to, every: q.every, rest: q.rest } : null;
}
/** An hour that is off, when nothing speaks up by itself. Rust goes by the same. */
export const isQuiet = (times: Times, now: Date) =>
  byOf(times) === 'schedule' && times.week[(now.getDay() + 6) % 7]?.[now.getHours()] === 0;
/** The quick choice as it was kept, or the one Sift starts with. It is on only while the week is what it says. */
export function quickOf({ quick, week }: Pick<Times, 'quick' | 'week'>): Quick {
  const q = toQuick(quick);
  const found = q ?? START;
  return { ...found, on: (q ? q.on : true) && sameWeek(weekOf(found), week) };
}
/** Times from somewhere else. Null when they are not times that Sift can go by. */
export function toTimes(raw: unknown): Times | null {
  const { by, quick, week, away, fresh } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lines = (all: unknown, n: number): all is unknown[] => Array.isArray(all) && all.length === n;
  if (!lines(week, 7) || !week.every((d) => lines(d, 24) && d.every((m) => whole(m, 0, MOST)))) return null;
  if (away !== null && !whole(away, 0, MOST)) return null;
  // Sift 1.1 did not have `by`, and always went by the week.
  const known = by === 'back' || by === 'off' ? by : 'schedule';
  return {
    by: known,
    quick: toQuick(quick),
    week: week as Week,
    away: away as number | null,
    // Sift 1.3 did not have it.
    fresh: whole(fresh, 1, MOST) ? (fresh as number) : FRESH,
  };
}
/** What Sift goes by. A week with every hour off is off, however it came about. */
export const byOf = ({ by, week }: Times): By => (by === 'schedule' && !shortest(week) ? 'off' : by);
/** These times by something else. A schedule without a single hour would be off, so it starts from the quick choice. */
export function goneBy(times: Times, by: By): Times {
  if (by !== 'schedule' || shortest(times.week)) return { ...times, by };
  const quick = { ...quickOf(times), on: true };
  return { ...times, by, quick, week: weekOf(quick) };
}
/** How old the last check has to be when you come back. */
export const agoWords = (fresh: number) =>
  `if the last check is more than ${fresh === 1 ? 'a minute' : `${fresh} minutes`} old`;
/** When GitHub is checked, in a few words. */
export function timesWords(times: Times): string {
  const by = byOf(times);
  if (by === 'off') return 'GitHub is checked only when you ask';
  if (by === 'back') return `GitHub is checked when you come back to Sift, ${agoWords(times.fresh)}`;
  const { on, days, from, to, every } = quickOf(times);
  const often = on ? every : shortest(times.week);
  const words = `GitHub is checked every ${often === 1 ? 'minute' : `${often} minutes`}`;
  if (!on) return `${words} at most, by hours of its own`;
  const day = days === 'weekdays' ? ' on weekdays' : '';
  return `${words}${day}${from > 0 || to < 24 ? `, ${hourName(from)} to ${hourName(to)}` : ''}`;
}

/** What someone typed, or null when it is not a number of minutes that Sift takes. */
export function minutesOf(text: string): number | null {
  const n = /^\d{1,4}$/.test(text.trim()) ? Number(text) : 0;
  return n >= 1 && n <= MOST ? n : null;
}

/** A place in the table: an hour and a day. -1 is the edge, which stands for the whole line. */
export type At = readonly [hour: number, day: number];
export type Box = { from: At; to: At };
const span = (a: number, b: number, all: number): [number, number] =>
  a < 0 || b < 0 ? [0, all - 1] : [Math.min(a, b), Math.max(a, b)];
/** The first and last hour and day in it, both included. */
export const linesOf = ({ from, to }: Box) => ({ hours: span(from[0], to[0], 24), days: span(from[1], to[1], 7) });
export function holds(box: Box, hour: number, day: number): boolean {
  const { hours, days } = linesOf(box);
  return hour >= hours[0] && hour <= hours[1] && day >= days[0] && day <= days[1];
}
export const withMinutes = (week: Week, box: Box, minutes: number): Week =>
  week.map((hours, day) => hours.map((old, hour) => (holds(box, hour, day) ? minutes : old)));
/** What all of these hours have in common, or null when they differ. */
export function commonOf(week: Week, box: Box): number | null {
  const all = week.flatMap((hours, day) => hours.filter((_, hour) => holds(box, hour, day)));
  return all.every((m) => m === all[0]) ? all[0]! : null;
}
/** "Mon to Fri, 09:00 to 18:00" */
export function boxWords(box: Box): string {
  const { hours, days } = linesOf(box);
  const [first, last] = [DAYS[days[0]], DAYS[days[1]]];
  const when = `${hourName(hours[0])} to ${hourName(hours[1] + 1)}`;
  return `${first === last ? first : `${first} to ${last}`}, ${when}`;
}

/** What GitHub gives most accounts in an hour. */
const POINTS = 5000;
/**
 * What one check costs with 80 PRs, by GitHub's rule: count the lists that a question can fill, and divide by 100. That
 * is 20 for each 30 PRs in one of the four lists, 31 for the alerts, and a few more for what was merged.
 */
const CHECK = 155;
/** Said beside the minutes when they come close to GitHub's limit, or pass it. */
export function costWords(minutes: number): string {
  const hourly = Math.round((CHECK * 60) / minutes / 100) * 100;
  if (hourly < POINTS / 2) return '';
  const every = minutes === 1 ? 'Every minute' : `Every ${minutes} minutes`;
  const cost = `${every} costs about ${hourly.toLocaleString('en-GB')} points an hour with 80 pull requests.`;
  const limit = `${POINTS.toLocaleString('en-GB')} for all your tools together`;
  return hourly > POINTS
    ? `${cost} GitHub gives most accounts ${limit}, so Sift will have to stop and wait.`
    : `${cost} GitHub gives most accounts ${limit}.`;
}
/** The shortest time in use, or 0 when every hour is off. */
export const shortest = (week: Week) => week.flat().reduce((a, m) => (m && (!a || m < a) ? m : a), 0);
