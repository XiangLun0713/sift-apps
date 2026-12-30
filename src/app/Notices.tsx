import { Fragment } from 'react';
import { Key } from '../Key';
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
          <Fragment key={`${outbox.label} ${outbox.at}`}>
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
            <button type="button" onClick={outbox.undo}>
              Undo <Key id="undo" />
            </button>
          </Fragment>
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
