import { by } from '../ai/services';
import type { Work } from '../app/useDrafting';
import { Lasts } from '../Lasts';
import './coming.css';

/** What Rust says while it works, in this order. */
const DRAFT = ['Starting', 'Getting the code', 'Reading the code', 'Checking each finding', 'Writing in your tone'];
const AGAIN = ['Starting', 'Getting the new code', 'Checking your draft again'];

type Props = { work: Work; own: boolean; onStop(): void };
/** Says how far Claude's draft is, and stops it. `own` when your comments are above it. */
export function Coming({ work: { step, again, since }, own, onStop }: Props) {
  const steps = again ? AGAIN : DRAFT;
  const at = steps.indexOf(step);
  const said = (
    <span>
      <output>{step}</output> · <Lasts since={since} /> ·{' '}
      <button type="button" onClick={onStop}>
        Stop
      </button>
    </span>
  );
  return (
    <div className="coming">
      {own ? (
        <p>
          {again ? `${by('review')} is checking it again` : `${by('review')} is drafting`}
          {said}
        </p>
      ) : (
        <h2>Draft review{said}</h2>
      )}
      <div className="far" aria-hidden="true">
        {steps.map((s, i) => (
          <i key={s} data-step={i < at ? 'done' : i === at ? 'at' : undefined} />
        ))}
      </div>
    </div>
  );
}

/** Stand where its comments will be, among the other things to read. */
export const ComingPlaces = () => (
  <>
    <Row />
    <Row />
  </>
);
const Row = () => (
  <div className="place" aria-hidden="true">
    <span className="w">
      <span className="ghost" />
      &nbsp;
    </span>
    <span className="p">&nbsp;</span>
  </div>
);
