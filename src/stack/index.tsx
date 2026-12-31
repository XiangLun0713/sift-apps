import { undoOf } from '../app/actions';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { keyOf } from '../model';
import { StackSection, WholeBrief } from './Layers';
import './stack.css';
import { Decide, StackSheet } from './Decide';
import { type Own, SHEET, useLayers } from './useLayers';
import { useRebase } from './useRebase';
import { type StackState, useStack } from './useStack';
import { nextWhole, WholeDiff } from './WholeDiff';

/** Where this PR stands in its stack, from the bottom up. */
const placeOf = ({ raw, asked }: StackState) => {
  const all = asked?.stack?.layers;
  if (!raw || !all) return raw?.stack?.size;
  const at = all.findIndex((l) => keyOf(l.pr) === keyOf(raw));
  return at < 0 || all.length < 2 ? all.length : `${at + 1} of ${all.length}`;
};

/** The whole stack in the three columns. */
const whole = (sift: Sift, own: Own, open: NonNullable<Own['open']>) => ({
  id: 'whole',
  title: sift.queue.build([open.whole?.layers[0]?.pr ?? open.known[0]!])[0]!.title,
  note: open.whole ? `${own.layers.length} PRs as one change` : 'Reading the layers',
  brief: () => <WholeBrief sift={sift} own={own} />,
  actions: () => own.layers.length > 0 && <Decide own={own} />,
  code: () => <WholeDiff sift={sift} own={own} />,
});

/** Every layer of a stack, also those nobody asked you about, and all of them read as one change. */
export const stack = feature({
  id: 'stack',
  use: (sift): Own => {
    const own = useStack(sift);
    return { ...own, by: useLayers(sift, own), rebase: useRebase(sift, own) };
  },
  Sheet: StackSheet,
  sections: (sift, own) => [
    !!own.raw &&
      !own.reads && {
        id: 'layers',
        title: 'Stack',
        count: placeOf(own),
        state: own.asked?.stack ? undefined : own.asked?.error ? 'failed' : 'loading',
        fixed: true,
        body: () => <StackSection sift={sift} own={own} />,
      },
  ],
  // A row of its own, so nothing on screen can be mistaken for the one PR that a decision is about.
  groups: (sift, own) => [
    // One that has a row among the PRs needs no second one.
    !!own.open &&
      !own.open.listed && {
        id: 'whole',
        name: 'Whole stack',
        view: own.open.view,
        rows: [whole(sift, own, own.open)],
      },
  ],
  stack: (sift, own) => own.reads && !!own.open && whole(sift, own, own.open),
  keys: (sift, own) =>
    own.reads && own.layers[0]
      ? {
          go: () => own.goLayer(keyOf(own.layers[0]!.pr)),
          approve: (e) => own.by.alone.hold.approve(e.code),
          comment: own.by.comment,
          keep: own.by.doubts.answers.keep,
          drop: own.by.doubts.answers.drop,
          ...(undoOf(own.by.alone) ? { undo: () => undoOf(own.by.alone)?.() } : {}),
          // It asks first, or sends what the open sheet shows. Another sheet has its own.
          confirm: () => {
            const { hold } = own.by.alone;
            if (sift.sheet.panel === SHEET && own.by.mode === 'approve') hold.confirm();
            else if (!sift.sheet.panel || sift.sheet.panel === SHEET) hold.post();
          },
          ...(own.by.isAll ? { nextPlace: () => own.by.hop(1), previousPlace: () => own.by.hop(-1) } : {}),
          ...(own.by.covers ? { whole: () => nextWhole(sift, own) } : {}),
        }
      : {},
  actions: (_, own) => [
    own.reads && own.rebase.can && { name: 'Rebase the stack in the terminal', group: 'act', run: own.rebase.go },
    own.reads &&
      own.by.review.writes &&
      !own.by.review.draft && {
        name: `Approve #${own.by.prs[own.by.now]!.n}`,
        group: 'act',
        key: 'approve',
        run: own.by.alone.hold.ask,
      },
    own.canRead && {
      name: 'Read the whole stack as one change',
      group: 'act',
      again: true,
      also: 'layers',
      run: own.readWhole,
    },
  ],
});
