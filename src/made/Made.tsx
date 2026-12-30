import { useState } from 'react';
import { MADE } from './figures';
import './made.css';

/** The version at the foot of the settings. A press tells what it took to get there, and nothing says that it can. */
export function Made({ version }: { version: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="version">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Sift {version}
      </button>
      {open && (
        <p>
          Since {MADE.since}, building it took Claude about {MADE.tokens} tokens in {MADE.sessions} sessions. About{' '}
          {MADE.reread} of that was reading the same things again. <i>An estimate, {MADE.asOf}.</i>
        </p>
      )}
    </div>
  );
}
