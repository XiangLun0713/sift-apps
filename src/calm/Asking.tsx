import type { Sift } from '../app/useSift';
import { Words } from '../bits';
import { byRule, OddPair } from '../gaps/OddPair';
import { Key } from '../Key';
import type { Pr } from '../model';
import type { Step } from './useSteps';

type Props = { sift: Sift; pr: Pr; step: Step; there: boolean };
/** One question or place, with what you can do about it. `there` says whether the code shows it already. */
export function Asking({ sift, pr, step, there }: Props) {
  const { questions, answers, reading } = sift;
  const { id, path, stop } = step;
  const q = questions.all.find((x) => x.id === id);
  const name = path.split('/').pop();
  const go = () => reading.goPlace(id);
  const next = (main: boolean) => (
    <button type="button" className={`btn${main ? ' main' : ''}`} onClick={() => reading.hop(1)}>
      Next <Key id="nextPlace" />
    </button>
  );
  return (
    <>
      <h2 tabIndex={-1} className={stop && !q?.odd ? 'claudes' : undefined}>
        {stop ? <Words>{stop.why}</Words> : `Claude has not read ${name}`}
      </h2>
      {q?.odd && <OddPair odd={q.odd} />}
      {q?.odd && (
        <p className="mid">
          {q.why} {byRule}
        </p>
      )}
      {q?.why && !q.odd && (
        <p className="why3">
          <Words>{q.why}</Words>
        </p>
      )}
      {q?.unsure && (
        <p className="mid">
          {pr.author} is not sure: {q.unsure}
        </p>
      )}
      {!stop && <p className="mid">So read this one yourself.</p>}
      <p className="mid">
        <button type="button" className="line mono" title={path} onClick={go}>
          {name}
          {stop && `, line ${stop.line}`}
        </button>
        {q?.answer && (q.answer === 'fine' ? ' You said it is fine.' : ` You ask ${pr.author}.`)}
      </p>
      <div className="do">
        {!there ? (
          <button type="button" className="btn main" onClick={go}>
            Show it <Key id="nextPlace" />
          </button>
        ) : q && !q.answer && answers.can ? (
          <>
            <button type="button" className="btn main" onClick={() => answers.fine(id)}>
              It's fine <Key id="keep" />
            </button>
            <button type="button" className="btn" onClick={() => answers.ask(id)}>
              Ask {pr.author} <Key id="comment" />
            </button>
            {next(false)}
          </>
        ) : (
          <>
            {next(true)}
            {q && answers.can && (
              <button
                type="button"
                className="btn"
                onClick={() => (q.answer === 'fine' ? answers.ask(id) : answers.fine(id))}
              >
                {q.answer === 'fine' ? `Ask ${pr.author}` : "It's fine"}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
