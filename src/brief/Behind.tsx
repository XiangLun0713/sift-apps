import type { Behind as State } from '../api';
import { num } from '../bits';
import { Key } from '../Key';
import type { Pr } from '../model';

const updating = (pr: Pr) =>
  `Updating merges ${pr.raw.baseRefName} in and starts CI again.${pr.approvals ? ' It may also drop approvals.' : ''}`;

/** How far your own PR is behind its target branch, and the way to catch up. */
export const Behind = ({
  pr,
  behind,
  onUpdate,
}: {
  pr: Pr;
  behind: State | undefined;
  onUpdate: (() => void) | null;
}) => (
  <div className="behind">
    {!behind ? (
      <span>
        Comparing with {pr.raw.baseRefName}
        <p className="mid unseen">{updating(pr)}</p>
      </span>
    ) : !behind.commits ? (
      <span>
        Up to date with {behind.base}
        <p className="mid">It has every commit of the target branch.</p>
      </span>
    ) : (
      <span>
        {num(behind.commits)} {behind.commits === 1 ? 'commit' : 'commits'} behind {behind.base}
        <p className="mid">{behind.can ? updating(pr) : 'GitHub cannot update it, because the changes conflict.'}</p>
      </span>
    )}
    {!behind && (
      <button type="button" className="btn sm unseen" disabled>
        Update <Key id="update" />
      </button>
    )}
    {onUpdate && (
      <button type="button" className="btn sm" onClick={onUpdate}>
        Update <Key id="update" />
      </button>
    )}
  </div>
);
