import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { PanelName } from './PanelName';
import { COMMENTS, LOG } from './places';

const NONE: Record<string, string> = {
  [LOG]: 'Select a PR to see the log of its checks.',
  [COMMENTS]: 'Select a PR to see its comments.',
};

type Props = { sift: Sift; features: Features; id: string; name: string; loose: boolean };
/**
 * A section in a place of its own. It keeps that place on a PR that has nothing for it. A log that is `loose` stands
 * there only for as long as it is open.
 */
export function Placed({ sift, features, id, name, loose }: Props) {
  const s = features.sections.find((x) => x.id === id);
  const state = s ? s.state : sift.rows.pr && 'empty';
  return (
    <section className="placed" aria-label={name} data-state={state}>
      <div className="sh">
        <PanelName sift={sift} id={id} name={name} sections={features.sections} />
        <span className="dim">{s?.count}</span>
        {loose && (
          <button type="button" className="btn sm bare" onClick={sift.pane.closeLog}>
            Close <Key id="close" />
          </button>
        )}
      </div>
      <div className={`sb ${s?.fill ? 'fill' : 'scroll'}`}>
        {s?.body?.() ?? (
          <p className="mid">
            {sift.rows.pr ? `${name}: nothing for this PR.` : (NONE[id] ?? `Select a PR to see ${name}.`)}
          </p>
        )}
      </div>
    </section>
  );
}
