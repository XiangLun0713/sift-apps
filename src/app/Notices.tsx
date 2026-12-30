import type { ReactNode } from 'react';
import { Key } from '../Key';
import './down.css';
import type { Notices as State } from './useNotices';

/** What went wrong, and the message at the foot with the time to undo. */
export function Notices({ notices: { problem, again, setProblem, outbox, message, say, offer } }: { notices: State }) {
  return (
    <>
      {problem && (
        <div id="problem" role="alert">
          <span>{problem}</span>
          {again && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                setProblem('');
                again();
              }}
            >
              Try again
            </button>
          )}
          <button type="button" className="btn sm" onClick={() => setProblem('')}>
            Close
          </button>
        </div>
      )}
      <output id="toast" className={outbox.label || message ? 'on' : ''}>
        {outbox.label ? (
          <Held key={`${outbox.label} ${outbox.at}`} down={outbox.decides} onLift={outbox.undo}>
            <svg viewBox="0 0 18 18" aria-hidden="true">
              {/* One that is back in sight after an undo has only the rest of its time. */}
              <circle
                cx="9"
                cy="9"
                r="7"
                style={
                  {
                    '--undo': `${outbox.ms}ms`,
                    animationDelay: `${outbox.at - Date.now()}ms`,
                  } as React.CSSProperties
                }
              />
            </svg>
            <span>{outbox.label}</span>
          </Held>
        ) : (
          <>
            <span>{message}</span>
            {message && offer && (
              <button
                type="button"
                onClick={() => {
                  say('');
                  offer.run();
                }}
              >
                {offer.name}
              </button>
            )}
          </>
        )}
      </output>
    </>
  );
}

/** What waits, with its undo. A decision is one button that stays down as long as it can be taken back, and a press lets it up. */
function Held({ down, onLift, children }: { down: boolean; onLift(): void; children: ReactNode }) {
  const undo = (
    <>
      Undo <Key id="undo" />
    </>
  );
  return down ? (
    <button
      type="button"
      className="down"
      aria-pressed="true"
      // The rest of a double click on what stood over it, such as the button of a sheet, takes nothing back.
      onClick={(e) => e.detail < 2 && onLift()}
    >
      {children}
      <b>{undo}</b>
    </button>
  ) : (
    <>
      {children}
      <button type="button" onClick={onLift}>
        {undo}
      </button>
    </>
  );
}
