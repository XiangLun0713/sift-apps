import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { TABS, type Tab } from './layouts';
import { COMMENTS, LOG, STACK } from './places';

const NAMES: Record<string, string> = { [LOG]: 'Check log', [STACK]: 'Stack', [COMMENTS]: 'Comments' };
const NONE: Record<string, string> = {
  [LOG]: 'Select a PR to see the log of its checks.',
  [STACK]: 'This PR is not part of a stack.',
  [COMMENTS]: 'Select a PR to see its comments.',
};

/** The section that a layout gives a place of its own. It keeps that place on a PR that does not have it. */
export function Side({ sift, features }: { sift: Sift; features: Features }) {
  const { side } = sift.layout;
  if (!side) return null;
  const s = features.sections.find((x) => x.id === side);
  return (
    <section id="side" aria-label={NAMES[side]}>
      <div className="sh">
        <b>{NAMES[side]}</b>
        <span className="dim">{s?.count}</span>
      </div>
      <div className={`sb ${s?.fill ? 'fill' : 'scroll'}`}>
        {s?.body() ?? (
          <p className="mid">{side === STACK && !sift.rows.pr ? 'Select a PR to see its stack.' : NONE[side]}</p>
        )}
      </div>
    </section>
  );
}

/** Small corner shows one part at a time. */
export const Tabs = ({ sift: { layout } }: { sift: Sift }) =>
  layout.at === 'corner' && (
    <div id="tabs">
      <div className="seg">
        {(Object.entries(TABS) as [Tab, string][]).map(([id, name]) => (
          <button type="button" key={id} aria-pressed={layout.tab === id} onClick={() => layout.turn(id)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
