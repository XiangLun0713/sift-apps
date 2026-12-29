import type { Work } from '../app/useDrafting';
import './coming.css';

/** What Rust says while it works, in this order. */
const DRAFT = ['Starting', 'Getting the code', 'Reading the code', 'Checking each finding', 'Writing in your tone'];
const AGAIN = ['Starting', 'Getting the new code', 'Checking your draft again'];

/** Stands where Claude's comments will be while it drafts them, and says how far it is. `own` when yours are above it. */
export function Coming({ work: { step, again }, own }: { work: Work; own: boolean }) {
  const steps = again ? AGAIN : DRAFT;
  const at = steps.indexOf(step);
  const said = <output>{step}</output>;
  return (
    <div className="coming">
      {own ? (
        <p>
          {again ? 'Claude is checking it again' : 'Claude is drafting'}
          {said}
        </p>
      ) : (
        <h2>
          Draft review<span>{said}</span>
        </h2>
      )}
      <div className="far" aria-hidden="true">
        {steps.map((s, i) => (
          <i key={s} data-step={i < at ? 'done' : i === at ? 'at' : undefined} />
        ))}
      </div>
      {!again && <Row />}
      {!again && !own && <Row />}
    </div>
  );
}

const Row = () => (
  <div className="place" aria-hidden="true">
    <span className="tick" />
    <span className="ghost" />
  </div>
);
