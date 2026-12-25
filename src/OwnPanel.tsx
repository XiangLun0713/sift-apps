import type { Plan, Way } from './api';
import { blockers } from './groups';
import { Key } from './Key';
import { called, type Pr } from './model';

export const METHODS: Record<string, string> = { MERGE: 'Merge commit', SQUASH: 'Squash', REBASE: 'Rebase' };
const TITLE: Record<Way, string> = {
  direct: 'Merge',
  queue: 'Add to the merge queue',
  auto: 'Merge when ready',
  stop: 'Waiting to merge',
  no: 'Cannot merge yet',
};
const GO: Record<Way, string> = {
  direct: 'Merge',
  queue: 'Add to the queue',
  auto: 'Merge when ready',
  stop: 'Take it out',
  no: '',
};
const list = (names: string[]) =>
  names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');

type Props = {
  pr: Pr;
  plan: Plan | undefined;
  error: string;
  method: string;
  onMethod(m: string): void;
  onGo(): void;
  onClose(): void;
};
/** The one confirmation before a PR is marked ready or merged. */
export function OwnPanel({ pr, plan, error, method, onMethod, onGo, onClose }: Props) {
  const name = called(pr.key);
  const draft = pr.raw.isDraft;
  const left = blockers(pr);
  const title = draft ? 'Mark ready for review' : plan ? TITLE[plan.way] : 'Merge';
  const go = draft ? 'Mark ready' : plan ? GO[plan.way] : 'Merge';
  const checks =
    plan &&
    [
      plan.passed && `${plan.passed} passed`,
      plan.failed.length && `failed: ${list(plan.failed)}`,
      plan.running.length && `running: ${list(plan.running)}`,
    ]
      .filter(Boolean)
      .join(' · ');
  const notes = draft ? left : plan ? (plan.way === 'stop' ? [] : plan.why) : [];
  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask own" role="dialog" aria-label={title}>
        <h3>{title}</h3>
        <p className="mid">
          {name} · {pr.title}
        </p>
        {error && <p className="minus">{error}</p>}
        {!draft && !plan && !error && <p className="mid">Asking GitHub how this can merge</p>}
        {plan && !draft && (
          <dl>
            <dt>Into</dt>
            <dd>{plan.base}</dd>
            {plan.methods.length > 0 && plan.way !== 'stop' && plan.way !== 'no' && (
              <>
                <dt>Method</dt>
                <dd>
                  {plan.methods.length > 1 ? (
                    <span className="seg">
                      {plan.methods.map((m) => (
                        <button type="button" key={m} aria-pressed={m === method} onClick={() => onMethod(m)}>
                          {METHODS[m]}
                        </button>
                      ))}
                    </span>
                  ) : (
                    METHODS[plan.methods[0]!]
                  )}
                </dd>
              </>
            )}
            <dt>Checks</dt>
            <dd>{checks || 'None'}</dd>
            <dt>Approved by</dt>
            <dd>{list(plan.approved) || 'Nobody'}</dd>
          </dl>
        )}
        {notes.length > 0 && (
          <>
            <p className="hd">
              {draft ? 'Still open' : plan?.way === 'auto' ? 'GitHub merges it once this is done' : 'In the way'}
            </p>
            <ul>
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </>
        )}
        {plan && !draft && plan.way !== 'no' && plan.way !== 'stop' && plan.warn.length > 0 && (
          <>
            <p className="hd">Before you merge</p>
            <ul className="warn">
              {plan.warn.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </>
        )}
        {draft && <p className="mid">Its reviewers are told as soon as it is ready.</p>}
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          {go && (
            <button type="button" className="btn main" disabled={!draft && !plan} onClick={onGo}>
              {go} <Key id="confirm" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
