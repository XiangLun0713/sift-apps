import { Key } from '../../Key';
import { undoWords } from '../../shell/undo';
import { count, type Run, sayStep } from './plan';
import type { Stacking } from './useStacking';

export const nameOfRun = (r: Run) => `A stack in ${r.repo}`;
const WORDS = { waits: 'starts in a moment', runs: 'being made', stopped: 'not finished', done: 'made' };
export const shortOfRun = (r: Run) => WORDS[r.state];

/** Every step of a stack that is being made: what is there, and what is not. */
export function MakingBrief({ run }: { run: Run }) {
  const { steps, done, state, why } = run;
  return (
    <>
      <div className="meta">
        <span>{run.repo}</span>
        <span>
          {done} of {count(steps.length, 'step')} done
        </span>
      </div>
      <h1>{nameOfRun(run)}</h1>
      {state === 'waits' && <p className="mid">It starts after {undoWords()}, so you can still undo it.</p>}
      {state === 'stopped' && (
        <>
          <p className="minus">
            It stopped at step {done + 1} of {steps.length}. {why}
          </p>
          <p>
            {done ? 'What is done stays on GitHub, and nothing after it was made.' : 'Nothing was made.'} You can go on
            from there.
          </p>
        </>
      )}
      <h2>Steps</h2>
      <ol className="steps">
        {steps.map((s, i) => {
          const said =
            i < done ? 'There' : i > done || state === 'waits' ? 'Not yet' : state === 'runs' ? 'Now' : 'Stopped';
          return (
            // eslint-disable-next-line react/no-array-index-key -- the steps never change their order
            <li key={i} aria-current={i === done && state === 'runs' ? 'step' : undefined}>
              <span className={said === 'Stopped' ? 'minus' : 'mid'}>{said}</span>
              <span>{sayStep(s)}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function MakingActions({ own: { running }, run }: { own: Stacking; run: Run }) {
  if (run.state === 'waits' || run.state === 'runs') return <span className="mid">Making the stack</span>;
  if (run.state === 'done')
    return (
      <button type="button" className="btn" onClick={running.leave}>
        Close
      </button>
    );
  return (
    <>
      <button type="button" className="btn main" onClick={running.goOn}>
        Go on <Key id="go" />
      </button>
      <button type="button" className="btn" onClick={running.leave}>
        Leave it as it is
      </button>
    </>
  );
}
