import type { Permission } from '../api';
import { Key } from '../Key';
import type { Doors } from './useDoors';

/** Something an AI wants to do itself, and has stopped for. */
export const AskBrief = ({ permission: { door, what, exactly, why } }: { permission: Permission }) => (
  <>
    <p className="meta">
      <span>Permission</span>
      <span>{door}</span>
    </p>
    <h1>{what}</h1>
    {exactly && <pre className="mono exactly">{exactly}</pre>}
    <p className="words">Why: {why}</p>
    <p className="note">
      {door} has stopped and waits for you. Your answer goes back to it, for this one time. Sift does nothing else with
      it.
    </p>
  </>
);

export const AskActions = ({ own, permission }: { own: Doors; permission: Permission }) => (
  <>
    <button type="button" className="btn main" onClick={() => own.answer(permission, true)}>
      Allow once <Key id="keep" />
    </button>
    <button type="button" className="btn" onClick={() => own.answer(permission, false)}>
      Refuse <Key id="drop" />
    </button>
  </>
);
