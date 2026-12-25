import { useMemo } from 'react';
import { called } from '../model';
import type { Script } from './script';
import { type Past, tryOn } from './usePast';

const MOST = 12;
type Props = { script: Script; past: Past; except?: string; onPr?(key: string): void };
/** What a script finds in the PRs that Sift still has. */
export function TrialView({ script, past, except, onPr }: Props) {
  const { tried, hits } = useMemo(() => tryOn(script, past.all, except), [script, past.all, except]);
  if (past.error) return <p className="mid">Sift could not read your past PRs. {past.error}</p>;
  if (!past.ready) return <p className="mid">Trying it on past PRs</p>;
  if (!tried) return <p className="mid">Sift has no {except ? 'other ' : ''}PRs from the last month to try it on</p>;
  const prs = `${tried} ${except ? 'other ' : ''}${tried === 1 ? 'PR' : 'PRs'}`;
  return (
    <>
      <p className="mid">
        {hits.length
          ? `Tried on ${prs} from the last month. It finds something in ${hits.length}.`
          : `Tried on ${prs} from the last month. It finds nothing.`}
      </p>
      {hits.length > 0 && (
        <div className="tried">
          {hits.slice(0, MOST).map(({ key, lines }) => {
            const words = `${called(key)} · ${lines} ${lines === 1 ? 'line' : 'lines'}`;
            return onPr ? (
              <button type="button" key={key} onClick={() => onPr(key)}>
                {words}
              </button>
            ) : (
              <span key={key}>{words}</span>
            );
          })}
          {hits.length > MOST && <span className="dim">and {hits.length - MOST} more</span>}
        </div>
      )}
    </>
  );
}
