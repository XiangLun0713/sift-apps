import type { Merged } from '../api';
import { feature } from '../feature';
import { called } from '../model';
import { Happened, MergedActions, MergedBrief, RevertButton } from './MergedView';
import { RevertSheet } from './RevertSheet';
import './after.css';
import { useAfter } from './useAfter';
import { keyOfMerged, shortOf, toneOf } from './words';

const Dot = ({ merged }: { merged: Merged }) => <i className={`mdot ${toneOf(merged)}`} />;

/** Your PRs after their merge: whether the branch is still green, and a revert when it is not. */
export const after = feature({
  id: 'after',
  use: useAfter,
  groups: (sift, own) => [
    {
      id: 'merged',
      name: 'Merged',
      view: 'mine',
      rows: own.all.map((merged) => {
        const props = { sift, own, merged };
        return {
          id: keyOfMerged(merged),
          title: merged.title,
          note: `${merged.pr.repo} #${merged.pr.number}`,
          value: shortOf(merged),
          mark: <Dot merged={merged} />,
          brief: () => <MergedBrief {...props} />,
          actions: () => <MergedActions {...props} />,
        };
      }),
    },
  ],
  // An alert opens the PR itself, so the news stands there too.
  sections: (sift, own) => {
    const merged = own.of(sift.rows.pr?.key);
    if (!merged) return [];
    const props = { sift, own, merged };
    return [
      {
        id: 'merge',
        title: 'After the merge',
        count: shortOf(merged),
        body: () => (
          <>
            <Happened {...props} />
            <RevertButton {...props} />
          </>
        ),
      },
    ];
  },
  actions: (_, own) =>
    own.all.flatMap((m) => {
      const name = called(keyOfMerged(m));
      return [
        {
          name: `After the merge of ${name}: ${shortOf(m)}`,
          group: 'go',
          also: 'main broken red green',
          run: () => own.go(m),
        },
        own.canRevert(m) && {
          name: `Write a revert of ${name}`,
          group: 'act',
          also: 'undo merge',
          run: () => own.write(m),
        },
      ];
    }),
  Sheet: RevertSheet,
});
