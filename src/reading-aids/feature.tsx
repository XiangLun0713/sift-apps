import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { repoOf, telling } from './guard';
import { GuardList } from './GuardList';
import { neighbour, pathOf, textOf } from './rows';
import { useBack } from './useBack';

/** Guards the line, or stops guarding it. */
export function guardRow({ rows, guards, notices, layout, pane }: Sift, row: HTMLElement | null) {
  const { pr } = rows;
  if (pr && layout.hidesCode) {
    pane.showCode();
    return notices.say('Here is the code. Pick the line, then guard it.');
  }
  if (!pr || !row) return notices.say('There is no line to guard here');
  if (row.dataset.guard) {
    guards.remove(row.dataset.guard);
    return notices.say('You no longer guard this line');
  }
  if (!row.dataset.now) return notices.say('This PR removes that line. Guard one that stays.');
  const text = textOf(row);
  if (!text) return notices.say('There is nothing on this line to guard');
  const [before, after] = [neighbour(row, 'previousElementSibling'), neighbour(row, 'nextElementSibling')];
  if (!telling(text) && !before && !after)
    return notices.say('This line looks like many others, so Sift could not find it again');
  const id = `guard${Date.now().toString(36)}`;
  guards.add({ id, repo: repoOf(pr), path: pathOf(row, pr), text, before, after });
  notices.say('Guarded. Sift stops you at a PR that changes this line.');
}

/** Going back to the line you left, and guarding a line. */
export const readingAids = feature({
  id: 'reading-aids',
  use: (sift) => ({ goBack: useBack(sift) }),
  keys: (sift, { goBack }) => ({
    previousLine: () => sift.trail.step(-1),
    nextLine: () => sift.trail.step(1),
    goBack,
    guard: () => guardRow(sift, sift.trail.row()),
  }),
  actions: (sift, { goBack }) => [
    { name: 'Back to the line you left', key: 'goBack', also: 'return previous', run: goBack },
    !!sift.rows.pr && {
      name: 'Guard this line, or stop',
      key: 'guard',
      also: 'watch breakpoint',
      run: () => guardRow(sift, sift.trail.row()),
    },
  ],
  sections: (sift) => {
    const { pr } = sift.rows;
    const here = pr ? sift.guards.all.filter((g) => g.repo === repoOf(pr)).length : 0;
    const changed = pr ? sift.guards.hits(pr).length : 0;
    return [
      here > 0 && {
        id: 'guards',
        title: 'Guarded lines',
        count: changed ? `${changed} changed here` : here,
        body: () => <GuardList sift={sift} />,
      },
    ];
  },
});
