import { by } from '../ai/services';
import { type PrRef, type Rating, refFrom, type Truer, type Weighed } from '../api';
import { called } from '../model';
import { differs, idOf } from './record';
import type { WeighState } from './useWeigh';
import { allTaken, type Taken, together, weigh as second } from './weigh';

const MOST = 50;
const RISK = { low: 'Low', medium: 'Medium', high: 'High' };
const WHO: Record<Truer, string> = { first: 'Sift’s rules were right', second: 'The second one was right' };

/** The PRs on which the two judgements of risk differ. */
export function Differences({ weigh, onPr }: { weigh: WeighState; onPr(pr: PrRef): void }) {
  const { live, all, decide } = weigh;
  if (!live || !all) return null;
  const apart = all.filter(differs);
  return (
    <section className="weighs">
      <h2>Where the two judgements of risk differ</h2>
      {!apart.length && <p className="mid">Nowhere so far.</p>}
      {apart.slice(0, MOST).map((w) => (
        <Difference key={idOf(w)} w={w} onPr={onPr} onDecide={(who) => decide(w, who)} />
      ))}
      {apart.length > MOST && <p className="mid">And {apart.length - MOST} more</p>}
    </section>
  );
}

const Said = ({ who, rating: { risk, why } }: { who: string; rating: Rating }) => (
  <>
    <dt>{who}</dt>
    <dd>
      <b>{RISK[risk]}</b> <span className="mid">{why.join('. ')}</span>
    </dd>
  </>
);

function Difference({ w, onPr, onDecide }: { w: Weighed; onPr(pr: PrRef): void; onDecide(who: Truer): void }) {
  const now = second(w.said);
  const both = together(w.first.risk, now.risk);
  return (
    <article className="scr" aria-label={w.title}>
      <button type="button" onClick={() => onPr(refFrom(w.pr))}>
        <b>{w.title}</b> <span className="mid">{called(w.pr)}</span>
      </button>
      <dl>
        <Said who="Sift’s rules" rating={w.first} />
        <Said who="Second judgement" rating={now} />
      </dl>
      <ul className="guards">
        {allTaken(w.said).map((t) => (
          <Proof key={t.ask} taken={t} />
        ))}
      </ul>
      <p className="mid">
        {both === w.first.risk
          ? `Taken together it would stay ${both}, because ${by('read')} can never lower a risk.`
          : `Taken together it would be ${both}.`}
      </p>
      <div>
        {(['first', 'second'] as const).map((who) => (
          <button
            type="button"
            key={who}
            className={`btn sm${w.truer === who ? ' main' : ''}`}
            aria-pressed={w.truer === who}
            onClick={() => onDecide(who)}
          >
            {WHO[who]}
          </button>
        ))}
      </div>
    </article>
  );
}

const Proof = ({ taken: { says, proof } }: { taken: Taken }) => (
  <li>
    <div className="gl">
      <span>{says}</span>
      {proof ? (
        <>
          <code>{proof.text}</code>
          <span className="dim">
            {proof.path}, {proof.line ? `line ${proof.line}` : 'a line that was removed'}
          </span>
        </>
      ) : (
        <span className="dim">No line shows it</span>
      )}
    </div>
  </li>
);
