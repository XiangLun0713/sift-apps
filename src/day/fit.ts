import { feature } from '../feature';
import { minutes } from '../focus';
import { ACTIVE, type Item } from '../groups';

/** How long you can say that you have, in minutes. */
export const TIMES = [10, 20];
const spell = (n: number) => (n < 60 ? `${n} min` : `${Math.round(n / 60)} h`);

/** What is still to review, in PRs or stacks and in time. */
export function left(items: Item[], done: Record<string, string>) {
  const prs = items.filter((i) => ACTIVE.includes(i.group)).map((i) => i.prs.filter((p) => !done[p.key]));
  const count = prs.filter((p) => p.length).length;
  const time = prs.flat().reduce((sum, p) => sum + minutes(p), 0);
  return { count, time: count ? spell(time) : '' };
}

/** How long you have, in ⌘K. The title of the list has the same choice. */
export const day = feature({
  id: 'day',
  actions: ({ rows }) => [
    rows.view === 'queue' &&
      !rows.running && {
        name: 'Fit the list into your time',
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
