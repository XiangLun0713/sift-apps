/** Compares how fast Sift is with quality/speed.json. `e2e/speed.spec.ts` measures it, and `scripts/pr.ts` keeps the limits. */
export type Measured = Record<string, number>;
/** `measured` is what it was when the limit was set, so that a reader sees the room between them. */
export type Limits = Record<string, { measured: number; limit: number }>;

export const median = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]!;
const said = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** What got slower, and what has no limit or was not measured, because then nobody would notice. */
export const slower = (now: Measured, limits: Limits): string[] => [
  ...Object.entries(now).flatMap(([what, n]) => {
    const was = limits[what];
    if (!was) return [`${what} has no limit in quality/speed.json. It is ${said(n)} now.`];
    return n > was.limit
      ? [`${what} went from ${said(was.measured)} to ${said(n)}, and ${said(was.limit)} is allowed.`]
      : [];
  }),
  ...Object.keys(limits)
    .filter((what) => !(what in now))
    .map((what) => `${what} has a limit in quality/speed.json, but was not measured.`),
];

/** The numbers of a run, one on each line. */
export const table = (now: Measured, limits: Limits) =>
  Object.entries(now)
    .map(([what, n]) => `${what}: ${said(n)} (limit ${limits[what] ? said(limits[what].limit) : 'missing'})`)
    .join('\n');

/** Limits that a pull request raised or took away. */
export const looser = (now: Limits, before: Limits): string[] =>
  Object.entries(before)
    .filter(([what, { limit }]) => !(now[what] && now[what].limit <= limit))
    .map(([what]) => `quality/speed.json allows more for “${what}”. A limit may only go down.`);
