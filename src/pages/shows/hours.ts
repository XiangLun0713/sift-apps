import { hourName, type Times, type Week } from '../../times/times';

/** Minutes between two checks while Sift is out of sight, as the Rust side works it out. 0 is an hour without checks. */
export const outOfSight = ({ week, away }: Times): Week =>
  week.map((hours) => hours.map((m) => (away === null ? m : m && away && Math.max(m, away))));

/** About how many checks these hours have. */
export const checksIn = (hours: number[]) => Math.round(hours.reduce((n, m) => n + (m ? 60 / m : 0), 0));

/** How dark an hour is drawn: 0 is quiet, and 3 checks at least every ten minutes. */
export const levelOf = (minutes: number) => (!minutes ? 0 : minutes <= 10 ? 3 : minutes < 60 ? 2 : 1);

/** The hours without checks in a row, such as "00:00 to 09:00". */
export function quietIn(hours: number[]): string[] {
  const starts = hours.flatMap((m, h) => (!m && (h === 0 || hours[h - 1]) ? [h] : []));
  return starts.map((from) => {
    const end = hours.findIndex((m, h) => h > from && m > 0);
    return `${hourName(from)} to ${hourName(end < 0 ? 24 : end)}`;
  });
}

const often = (m: number) => (m === 1 ? 'every minute' : m === 60 ? 'every hour' : `every ${m} minutes`);
/** What each shade in the drawing stands for. Only those that are in it, the darkest first. */
export function legendOf(week: Week): { level: number; says: string }[] {
  const all = [...new Set(week.flat())].sort((a, b) => a - b);
  return [3, 2, 1, 0].flatMap((level) => {
    const here = all.filter((m) => levelOf(m) === level);
    if (!here.length) return [];
    const [first, last] = [here[0]!, here.at(-1)!];
    const says = !level ? 'quiet' : first === last ? often(first) : `every ${first} to ${last} minutes`;
    return [{ level, says }];
  });
}
