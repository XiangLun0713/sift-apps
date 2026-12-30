import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { goLine } from '../reading-aids/goLine';
import { reviewedAt } from '../since';
import { type Pointed, pointedAt, pointedWords } from './pointed';

const found = ({ rows: { pr }, queue: { me }, reading: { changes } }: Sift): Pointed[] => {
  const reviewed = pr && reviewedAt(pr.raw, me);
  return pr && reviewed && changes ? pointedAt(pr, me, reviewed, changes) : [];
};

/** On a PR that comes back: the author changed the very line you commented on. */
export const pointed = feature({
  id: 'pointed',
  sections: (sift) => {
    const all = found(sift);
    const [first] = all;
    const go = ({ line }: Pointed) => {
      const { pane, reading, trail, scroll } = sift;
      const pr = sift.rows.pr!;
      trail.leave(pr.key);
      void goLine({ pr, pane, reading, trail, scroll }, { line });
    };
    return [
      !!first && {
        id: 'lines',
        name: 'Lines you pointed at',
        title: pointedWords(sift.rows.pr!.author, all),
        ...(all.length === 1
          ? { go: () => go(first) }
          : {
              body: () =>
                all.map((p) => (
                  <div key={p.id} className="th">
                    <button type="button" className="jump" onClick={() => go(p)}>
                      <span className="mid clamp">{p.said}</span>
                      <span className="mono">{p.now ?? 'Taken out'}</span>
                    </button>
                  </div>
                )),
            }),
      },
    ];
  },
});
