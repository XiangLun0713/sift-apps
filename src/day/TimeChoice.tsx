import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { minutes } from '../focus';
import { ACTIVE, type Item } from '../groups';

const TIMES = [10, 20];
const spell = (n: number) => (n < 60 ? `${n} min` : `${Math.round(n / 60)} h`);

/** What is still to review, in PRs or stacks and in time. */
export function left(items: Item[], done: Record<string, string>, fitted: boolean) {
  const prs = items.filter((i) => ACTIVE.includes(i.group)).map((i) => i.prs.filter((p) => !done[p.key]));
  const count = prs.filter((p) => p.length).length;
  const time = prs.flat().reduce((sum, p) => sum + minutes(p), 0);
  const what = fitted ? 'to review' : count === 1 ? 'needs your review' : 'need your review';
  return { count, words: count ? `${what}, ${spell(time)}` : what };
}

/** Beside the sort: how long you have. The list then holds only what fits. */
export const TimeChoice = ({ sift: { rows, queue } }: { sift: Sift }) => (
  <label className="sortb">
    Time:{' '}
    <select value={rows.fitted?.time ?? 0} disabled={!!queue.blank} onChange={(e) => rows.fit(Number(e.target.value))}>
      {[0, ...TIMES].map((t) => (
        <option key={t} value={t}>
          {t ? `${t} min` : 'All'}
        </option>
      ))}
    </select>
    <span className="dim">▾</span>
  </label>
);

/** The same choice in ⌘K. */
export const day = feature({
  id: 'day',
  actions: ({ rows }) => [
    rows.view === 'queue' &&
      !rows.running && {
        name: 'Fit the list into your time',
        tool: 'time',
        group: 'act',
        again: true,
        also: 'minutes 10 20 day',
        note: rows.fitted ? `${rows.fitted.time} min` : 'all',
        menu: [0, ...TIMES].map((t) => ({
          name: t ? `${t} minutes` : 'All of it',
          on: (rows.fitted?.time ?? 0) === t,
          run: () => rows.fit(t),
        })),
      },
  ],
});
