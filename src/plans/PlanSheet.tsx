import { useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { Reviewers } from '../open/Reviewers';
import { Sheet } from '../Sheet';
import { ASKS, nameOfPlace } from './plan';
import type { Plans } from './usePlans';

type Props = { sift: Sift; own: Plans; onClose(): void };
/** Three lines about something you want to build, for someone to answer before you do. */
export function PlanSheet({ own, onClose }: Props) {
  const { draft, to, places, change } = own;
  const send = useRef(own.ask);
  send.current = own.ask;
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) send.current();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  const known = Array.isArray(places) ? places : [];
  return (
    <Sheet name="Ask before the code" className="ask preview edit" onClose={onClose}>
      <h3>Ask before the code</h3>
      <p className="mid">These lines become an issue on GitHub, given to the people you ask.</p>
      <div className="scroll">
        <label>
          Idea
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the sheet opens for writing
            autoFocus
            value={draft.title}
            placeholder="Let people save two addresses"
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        {ASKS.map(([id, question]) => (
          <label key={id} className="above">
            {question}
            <input value={draft[id]} onChange={(e) => change({ [id]: e.target.value })} />
          </label>
        ))}
        <label>
          Repository
          <select
            value={to ? nameOfPlace(to) : ''}
            disabled={!known.length}
            onChange={(e) => change({ to: known.find((p) => nameOfPlace(p) === e.target.value), asked: [] })}
          >
            {!known.length && <option value="">{places ? 'None' : 'Loading'}</option>}
            {known.map((p) => (
              <option key={nameOfPlace(p)}>{nameOfPlace(p)}</option>
            ))}
          </select>
        </label>
        {typeof places === 'string' && <p className="minus">{places}</p>}
        {Array.isArray(places) && !known.length && (
          <p className="mid">No repository you can push to has issues turned on.</p>
        )}
        {to && (
          <Reviewers
            key={nameOfPlace(to)}
            people
            at={to}
            asked={draft.asked}
            suggested={own.suggested}
            onChange={(asked) => change({ asked })}
          />
        )}
      </div>
      <div className="go">
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
        <button type="button" className="btn main" disabled={!own.canAsk} onClick={own.ask}>
          Ask <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
