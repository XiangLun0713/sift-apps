import { stackCovers } from '../critical/StackCritical';
import { feature } from '../feature';
import { Key } from '../Key';
import { keyOf } from '../model';
import { StackSection, WholeBrief } from './Layers';
import './stack.css';
import { type StackState, useStack } from './useStack';
import { nextWhole, WholeDiff } from './WholeDiff';

/** Where this PR stands in its stack, from the bottom up. */
const placeOf = ({ raw, asked }: StackState) => {
  const all = asked?.stack?.layers;
  if (!raw || !all) return raw?.stack?.size;
  const at = all.findIndex((l) => keyOf(l.pr) === keyOf(raw));
  return at < 0 || all.length < 2 ? all.length : `${at + 1} of ${all.length}`;
};

/** Every layer of a stack, also those nobody asked you about, and all of them read as one change. */
export const stack = feature({
  id: 'stack',
  use: useStack,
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
    !!own.open && {
      id: 'whole',
      name: 'Whole stack',
      view: own.open.view,
      rows: [
        {
          id: 'whole',
          title: sift.queue.build([own.open.whole?.layers[0]?.pr ?? own.open.known[0]!])[0]!.title,
          note: own.open.whole ? `${own.layers.length} PRs as one change` : 'Reading the layers',
          brief: () => <WholeBrief sift={sift} own={own} />,
          actions: () => {
            const [first] = own.layers;
            return (
              first && (
                <button type="button" className="btn main" onClick={() => own.goLayer(keyOf(first.pr))}>
                  Start at the bottom <Key id="go" />
                </button>
              )
            );
          },
          code: () => <WholeDiff sift={sift} own={own} />,
        },
      ],
    },
  ],
  keys: (sift, own) =>
    own.reads && own.layers[0]
      ? {
          go: () => own.goLayer(keyOf(own.layers[0]!.pr)),
          ...(own.change && stackCovers(sift.critical.first, own.layers, own.filesOf)
            ? { whole: () => nextWhole(sift, own) }
            : {}),
        }
      : {},
  actions: (_, own) => [
    own.canRead && { name: 'Read the whole stack as one change', group: 'act', also: 'layers', run: own.readWhole },
  ],
});
