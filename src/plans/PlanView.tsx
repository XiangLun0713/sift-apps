import { ago } from '../bits';
import { Key } from '../Key';
import { ASKS, type Plan, SAYS } from './plan';
import type { Plans } from './usePlans';

type Props = { own: Plans; plan: Plan };
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** The three lines, and what was said about them. */
export const PlanBrief = ({ own, plan }: Props) => (
  <>
    <div className="meta">
      <span>{plan.at.repo}</span>
      <span>#{plan.at.number}</span>
      <span>a plan by {plan.own ? 'you' : plan.author}</span>
      <span>{ago(Date.parse(plan.created))}</span>
    </div>
    <h1>{plan.title}</h1>
    <dl className="plan">
      {ASKS.map(([id, question]) => (
        <div key={id}>
          <dt>{question}</dt>
          <dd>{plan.lines[id]}</dd>
        </div>
      ))}
    </dl>
    {!plan.own && !own.doneTo(plan) && (
      <label className="planwords">
        <span className="mid">Anything to add</span>
        <textarea rows={3} value={own.wordsFor(plan)} onChange={(e) => own.setWords(plan, e.target.value)} />
      </label>
    )}
    {(plan.own || plan.answers.length > 0) && (
      <>
        <h2>Answers</h2>
        {!plan.answers.length && <p className="mid">Nobody has answered yet.</p>}
        {plan.answers.map((a) => (
          <p key={a.who} className="planans">
            <b>{a.who}</b> {SAYS[a.say]} {a.words}
          </p>
        ))}
      </>
    )}
    {plan.own && (
      <p className="mid">
        When you build it, write <span className="mono">Closes #{plan.at.number}</span> in the PR. GitHub then links the
        two, and closes this when the PR is merged.
      </p>
    )}
  </>
);

export const PlanActions = ({ own, plan }: Props) => {
  const done = own.doneTo(plan);
  if (done) return <span className="mid">{sentence(done)}</span>;
  if (plan.own)
    return (
      <button type="button" className="btn" onClick={() => own.takeBack(plan)}>
        Take it back
      </button>
    );
  return (
    <>
      <button type="button" className="btn main" onClick={() => own.answer(plan, 'yes')}>
        Yes, build it <Key id="keep" />
      </button>
      <button type="button" className="btn" onClick={() => own.answer(plan, 'simpler')}>
        Try the simpler way
      </button>
      <button type="button" className="btn" onClick={() => own.answer(plan, 'no')}>
        No <Key id="drop" />
      </button>
    </>
  );
};
