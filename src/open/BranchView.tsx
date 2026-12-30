import { by } from '../ai/services';
import type { Pushed } from '../api';
import { ago, num, Words } from '../bits';
import { Key } from '../Key';
import { Lasts } from '../Lasts';
import type { Pr } from '../model';
import { Waits } from '../Waits';
import { priceOf } from './branch';
import type { All } from './useAll';
import type { Open } from './useOpen';

type Props = { own: Open; branch: Pushed; mine: Pr[] };

/** How much of someone's day the PR takes. */
export function Price({ own, branch, mine }: Props) {
  const pr = own.prOf(branch);
  if (!pr) return null;
  const { asks, usual } = priceOf(
    pr,
    own.askedOf(branch).map((r) => r.name),
    mine,
  );
  return (
    <p>
      <b>{asks}</b> <span className="mid">{usual}</span>
    </p>
  );
}

type CheckProps = { own: Open; branch: Pushed; onGo?(id: string): void };
/** The questions a reviewer would get. They stay on this Mac, and never become comments. */
export const PrivateCheck = (props: CheckProps) =>
  props.own.ai && props.own.lookOf(props.branch)?.files?.length ? (
    <div className="owncheck">
      <Check {...props} />
    </div>
  ) : null;

function Check({ own, branch, onGo }: CheckProps) {
  const check = own.checkOf(branch);
  if (!check || 'error' in check)
    return (
      <>
        <button type="button" className="btn sm" onClick={() => own.check(branch)}>
          Check it privately first
        </button>
        {check ? (
          <p className="minus">
            {by('read')} could not check it. {check.error}
          </p>
        ) : (
          <p className="mid">{by('read')} asks what a reviewer would ask. Only you see it.</p>
        )}
      </>
    );
  if ('busy' in check)
    return (
      <p className="mid">
        <output>{by('read')} is reading it. This can take a minute, and you can go on.</output>{' '}
        <Lasts since={check.since} />
      </p>
    );
  const { questions } = check.said;
  if (!questions.length) return <p className="mid">{by('read')} has nothing to ask about it. Only you see this.</p>;
  return (
    <>
      <p className="mid">
        {questions.length === 1 ? 'A reviewer would ask this.' : 'A reviewer would ask these.'} Only you see it.
      </p>
      <ul className="selfcheck">
        {questions.map((q, i) => {
          const words = (
            <>
              <span className="w">
                <Words>{q.question}</Words>
              </span>
              <span className="p">
                {q.path}, line {q.line}
              </span>
            </>
          );
          return (
            <li key={`${q.path}:${q.line}:${q.question}`}>
              {onGo ? (
                <button type="button" onClick={() => onGo(pinOf(i))}>
                  {words}
                </button>
              ) : (
                words
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
/** The id of a question on its line in the code. */
export const pinOf = (i: number) => `ask-self-${i}`;

/** The second column: what is on the branch, and what a PR from it would cost. */
export function BranchBrief({ own, branch, mine, onGo }: Props & { onGo(id: string): void }) {
  const look = own.lookOf(branch);
  const { at, title, pushed } = branch;
  return (
    <>
      <div className="meta">
        <span>{at.repo}</span>
        <span className="mono">{at.branch}</span>
        <span>pushed {ago(Date.parse(pushed))}</span>
      </div>
      <h1>{title}</h1>
      {own.error && <p className="minus">{own.error}</p>}
      {!look && !own.error && <Waits says="Getting the changes from GitHub" />}
      {look && !look.commits.length && <p className="mid">Everything on it is in {own.baseOf(branch)} already.</p>}
      {look && look.commits.length > 0 && (
        <>
          <p className="mid">No PR yet. It would go into {own.baseOf(branch)}.</p>
          {look.files === null && <p className="unr">It changes more files than Sift can show here.</p>}
          <h2>What it asks</h2>
          <Price own={own} branch={branch} mine={mine} />
          {own.ai && !!look.files?.length && <h2>Your own check</h2>}
          <PrivateCheck own={own} branch={branch} onGo={onGo} />
          <h2>
            Commits<span>{num(look.commits.length)}</span>
          </h2>
          <ul>
            {look.commits
              .map((c) => (
                <li key={c.oid} className="onecommit">
                  {c.text.split('\n')[0]}
                </li>
              ))
              .reverse()}
          </ul>
        </>
      )}
    </>
  );
}

export function BranchActions({ own, branch }: { own: All; branch: Pushed }) {
  const sent = own.isSent(branch);
  if (sent) return <span className="mid">{sent.charAt(0).toUpperCase() + sent.slice(1)}</span>;
  return (
    <>
      <button
        type="button"
        className="btn main"
        disabled={!own.lookOf(branch)?.commits.length}
        onClick={() => own.write(branch)}
      >
        Open a PR <Key id="go" />
      </button>
      {(own.lookOf(branch)?.commits.length ?? 0) > 1 && (
        <button type="button" className="btn" onClick={() => own.stacking.fromBranch(branch)}>
          Cut into a stack
        </button>
      )}
      <button type="button" className="btn" onClick={() => own.hide(branch)}>
        Hide
      </button>
    </>
  );
}
