import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { repoOf, telling } from './guard';
import { GuardList } from './GuardList';
import { neighbour, pathOf, textOf } from './rows';
import { useBack } from './useBack';
import { Uses } from './Uses';
import { USES } from './useUses';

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
  const [before, after] = [neighbour(row, -1), neighbour(row, 1)];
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
    inspect: () => sift.uses.inspect(),
    guard: () => guardRow(sift, sift.trail.row()),
  }),
  actions: (sift, { goBack }) => [
    { name: 'Back to the line you left', group: 'go', key: 'goBack', also: 'return previous', run: goBack },
    !!sift.rows.pr &&
      !sift.shell.parts.isOff(USES) && {
        name: 'Who else uses a name',
        group: 'go',
        key: 'inspect',
        also: 'inspect peek callers references',
        run: () => sift.uses.inspect(),
      },
    !!sift.rows.pr && {
      name: 'Guard this line, or stop',
      group: 'act',
      key: 'guard',
      also: 'watch breakpoint',
      run: () => guardRow(sift, sift.trail.row()),
    },
  ],
  sections: (sift) => {
    const { pr } = sift.rows;
    const here = pr ? sift.guards.all.filter((g) => g.repo === repoOf(pr)).length : 0;
    const changed = pr ? sift.guards.hits(pr).length : 0;
    const { name, count, state } = sift.uses;
    return [
      !!name && {
        id: 'uses',
        title: 'Who else uses it',
        count,
        state,
        body: () => <Uses key={pr?.key} sift={sift} />,
      },
      here > 0 && {
        id: 'guards',
        title: 'Guarded lines',
        count: changed ? `${changed} changed here` : here,
        body: () => <GuardList sift={sift} />,
      },
    ];
  },
});
