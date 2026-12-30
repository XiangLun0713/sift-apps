import { by } from '../ai/services';
import type { Sift } from '../app/useSift';
import { Words } from '../bits';
import { byRule, OddPair } from '../gaps/OddPair';
import { Key } from '../Key';
import type { Pr } from '../model';
import { Would } from '../questions/QuestionPin';
import type { Step } from './useSteps';

type Props = { sift: Sift; pr: Pr; step: Step; there: boolean };
/** One doubt or place, with what you can do about it. `there` says whether the code shows it already. */
export function Asking({ sift, pr, step, there }: Props) {
  const { questions, answers, reading } = sift;
  const { id, path, stop } = step;
  const doubt = questions.all.find((x) => x.id === id);
  const answer = doubt?.answer;
  const name = path.split('/').pop();
  const go = () => reading.goPlace(id);
  return (
    <>
      <h2 tabIndex={-1} className={stop && !doubt?.odd ? 'claudes' : undefined}>
        {stop ? <Words>{stop.why}</Words> : `${by('read')} has not read ${name}`}
      </h2>
      {doubt?.odd && <OddPair odd={doubt.odd} />}
      {doubt?.odd && (
        <p className="mid">
          {doubt.why} {byRule}
        </p>
      )}
      {doubt?.why && !doubt.odd && (
        <p className="why3">
          <Words>{doubt.why}</Words>
        </p>
      )}
      {doubt?.unsure && (
        <p className="mid">
          {pr.author} is not sure: {doubt.unsure}
        </p>
      )}
      {!stop && <p className="mid">So read this one yourself.</p>}
      <p className="mid">
        {path ? (
          <button type="button" className="line mono" title={path} onClick={go}>
            {name}
            {stop && `, line ${stop.line}`}
          </button>
        ) : (
          'About the whole PR'
        )}
        {answer && (answer === 'told' ? ' It is in your review.' : ' You let it go.')}
      </p>
      {doubt && <Would doubt={doubt} author={pr.author} />}
      <div className="do">
        {there ? (
          <>
            {/* None of these stands out while it is open, because Sift does not know which is right. */}
            {doubt && answers.can && (
              <>
                {answer !== 'told' && (
                  <button type="button" className="btn" onClick={() => answers.tell(id)}>
                    Tell {pr.author} <Key id="keep" />
                  </button>
                )}
                {answer !== 'gone' && (
                  <button type="button" className="btn" onClick={() => answers.letGo(id)}>
                    Let it go <Key id="drop" />
                  </button>
                )}
                {!answer && (
                  <button type="button" className="btn" onClick={() => answers.own(id)}>
                    Own words <Key id="comment" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className={`btn${doubt && !answer && answers.can ? ' bare' : ' main'}`}
              onClick={() => reading.hop(1)}
            >
              Next <Key id="nextPlace" />
            </button>
          </>
        ) : (
          <button type="button" className="btn main" onClick={go}>
            Show it <Key id="nextPlace" />
          </button>
        )}
      </div>
    </>
  );
}
