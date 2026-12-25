import { Key } from '../Key';
import { whenWords } from '../snooze';
import type { Snooze } from './useSnooze';

/** Asks how long a PR may sleep. */
export function SnoozePanel({ snooze: { stacked, snooze }, onClose }: { snooze: Snooze; onClose(): void }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: esc is handled for the whole window
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask" role="dialog" aria-label="Snooze">
        <h3>Snooze {stacked ? 'this stack' : 'this PR'}</h3>
        <p className="mid">It leaves your queue and the count, and comes back by itself. GitHub is not told.</p>
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          <button type="button" className="btn" onClick={() => snooze(false)}>
            Until {whenWords(new Date())} 08:00 <Key id="untilMorning" />
          </button>
          <button type="button" className="btn" onClick={() => snooze(true)}>
            Until the next push <Key id="untilPush" />
          </button>
        </div>
      </div>
    </div>
  );
}
