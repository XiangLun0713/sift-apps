import type { Suggestion } from '../api';
import { Words } from '../bits';
import { Key } from '../Key';
import { called } from '../model';
import { around, type Batch } from './batches';
import type { Doors } from './useDoors';

type Props = { own: Doors; batch: Batch };
const place = (s: Suggestion) => `${s.path.split('/').pop()}, line ${s.line}`;

/** The comments of one AI on one PR. The one on top is what the keys decide on. */
export function WaitingBrief({ own, batch }: Props) {
  const { all, door, pr } = batch;
  const stuck = own.stuck(batch);
  return (
    <>
      <p className="meta">
        <span>{called(pr)}</span>
        <span>Suggested by {door}</span>
      </p>
      <h1>{own.prs.get(pr)?.title}</h1>
      <p className="mid">
        {stuck || 'What you keep goes into your draft. Nothing is posted until you post your review.'}
      </p>
      <div className="hints">
        {all.map((s, i) => (
          <article key={s.id} className={i ? undefined : 'now'} aria-label={`Comment on ${place(s)}`}>
            <p className="mono dim">{place(s)}</p>
            <pre className="mono">{s.quote}</pre>
            <p className="words">
              <Words>{s.text}</Words>
            </p>
            {s.why && (
              <p className="mid words">
                Why: <Words>{s.why}</Words>
              </p>
            )}
            {i > 0 && (
              <div className="row3">
                <button type="button" className="btn sm" disabled={!!stuck} onClick={() => own.decide(batch, true, s)}>
                  Keep
                </button>
                <button type="button" className="btn sm" onClick={() => own.decide(batch, false, s)}>
                  Drop
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

export function WaitingActions({ own, batch }: Props) {
  const more = batch.all.length > 1;
  return (
    <>
      <button type="button" className="btn main" disabled={!!own.stuck(batch)} onClick={() => own.decide(batch, true)}>
        Keep{more && ' the first'} <Key id="keep" />
      </button>
      <button type="button" className="btn" onClick={() => own.decide(batch, false)}>
        Drop{more && ' the first'} <Key id="drop" />
      </button>
    </>
  );
}

/** The code each comment is about, in the same order. */
export const WaitingCode = ({ own, batch }: Props) => (
  <div className="log code">
    {batch.all.map((s) => {
      const lines = around(own.prs.get(batch.pr)?.files ?? null, s);
      return (
        <section key={s.id} className="spot" aria-label={place(s)}>
          <h3>{s.path}</h3>
          {lines.map((l) => (
            <div key={l.new} className={`ln${l.new === s.line ? ' at1' : ''}`}>
              <i>{l.new}</i>
              <span>{l.text}</span>
            </div>
          ))}
          {!lines.length && <p className="mid">This code is not in the PR any more.</p>}
        </section>
      );
    })}
  </div>
);
