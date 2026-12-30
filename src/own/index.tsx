import type { Sift } from '../app/useSift';
import { feature, sheetOf } from '../feature';
import { beside } from '../pages/Beside';
import { Owed } from '../pages/shows/Owed';
import { Digest } from './Digest';
import { Given } from './Given';
import { daysOf, late, moveOf, names } from './move';

/** Reviewers of the PR you are on who have had it for a day, when it is yours and their move. */
function slow({ rows: { pr }, queue: { now } }: Sift) {
  return pr?.own && pr.raw.state === 'OPEN' && moveOf(pr).group === 'reviewer' ? late(pr.raw, now) : [];
}

/** Your own PRs: the way to a nudge for a slow reviewer, a digest of all that wait, and the reviews you asked for and gave. */
export const own = feature({
  id: 'own',
  sections: (sift) => {
    const { pr } = sift.rows;
    const [first, ...rest] = slow(sift);
    return [
      !!pr &&
        !!first && {
          id: 'nudge',
          name: 'Nudge',
          title: `Nudge ${names([first, ...rest].map((w) => w.who))}`,
          count: daysOf(first.since, sift.queue.now),
          go: () => void sift.next.nudge(pr),
        },
    ];
  },
  actions: (sift) => [
    !!sift.rows.pr &&
      slow(sift).length > 0 && {
        name: `Nudge ${names(slow(sift).map((w) => w.who))}`,
        group: 'act',
        often: true,
        also: 'remind ping reviewer first look',
        run: () => void sift.next.nudge(sift.rows.pr!),
      },
    sift.rows.view === 'mine' && {
      name: 'Write a digest of what waits for review',
      tool: 'digest',
      group: 'act',
      again: true,
      also: 'nudge remind reviewers standup copy',
      run: () => sift.sheet.setPanel(sheetOf('own')),
    },
  ],
  pages: (sift) => [
    {
      id: 'given',
      name: 'Asked and given',
      group: 'Extras',
      about: 'The reviews you wait for, and those you gave',
      at: 2,
      ...beside(
        sift,
        () => <Given />,
        () => <Owed sift={sift} />,
      ),
    },
  ],
  Sheet: Digest,
});
