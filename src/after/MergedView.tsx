import { api, type Merged } from '../api';
import type { Sift } from '../app/useSift';
import { ago } from '../bits';
import type { After } from './useAfter';
import { sentenceOf } from './words';

type Props = { sift: Sift; own: After; merged: Merged };
/** What happened after the merge: the failed checks, and the PR that may be behind them. */
export function Happened({ sift, merged }: Props) {
  const { state } = merged;
  const checks = 'checks' in state ? state.checks.filter((c) => c.name) : [];
  const others = state.is === 'broke' ? state.with : state.is === 'before' && state.by ? [state.by] : [];
  return (
    <div className="after">
      <p>{sentenceOf(merged)}</p>
      {checks.length > 0 && (
        <ul>
          {checks.map((c) => (
            <li key={c.name}>
              <span className="no">{c.name}</span>
              {c.url.startsWith('https://') && (
                <button type="button" onClick={() => api.browse(c.url).catch(sift.notices.say)}>
                  Open its page
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {others.map((b) => (
        <button type="button" className="by-pr" key={b.pr.number} onClick={() => sift.moves.openRef(b.pr)}>
          <b>{b.title}</b>
          <span>
            #{b.pr.number} · {b.who}
          </span>
        </button>
      ))}
    </div>
  );
}

export function RevertButton({ sift, own, merged }: Props) {
  if (merged.revert) {
    const pr = { ...merged.pr, number: merged.revert };
    return (
      <button type="button" className="btn main" onClick={() => sift.moves.openRef(pr)}>
        Open the revert, #{merged.revert}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`btn${merged.state.is === 'broke' ? ' main' : ''}`}
      disabled={!own.canRevert(merged)}
      onClick={() => own.write(merged)}
    >
      Write a revert
    </button>
  );
}

/** The second column of a merged PR. */
export function MergedBrief({ sift, own, merged }: Props) {
  return (
    <>
      <div className="meta">
        <span>{merged.pr.repo}</span>
        <span>#{merged.pr.number}</span>
        <span>merged into {merged.base}</span>
        <span>{ago(Date.parse(merged.at))}</span>
      </div>
      <h1>{merged.title}</h1>
      <h2>After the merge</h2>
      <Happened sift={sift} own={own} merged={merged} />
    </>
  );
}

export const MergedActions = ({ sift, own, merged }: Props) => (
  <>
    <RevertButton sift={sift} own={own} merged={merged} />
    <button type="button" className="btn" onClick={() => sift.moves.openRef(merged.pr)}>
      Open the PR
    </button>
    <button type="button" className="btn" onClick={() => own.stop(merged)}>
      Stop following
    </button>
  </>
);
