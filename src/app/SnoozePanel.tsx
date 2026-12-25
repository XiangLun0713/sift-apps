import { Key } from '../Key';
import { Sheet } from '../Sheet';
import { whenWords } from '../snooze';
import type { Snooze } from './useSnooze';

/** Asks how long a PR may sleep. */
export function SnoozePanel({ snooze: { stacked, snooze }, onClose }: { snooze: Snooze; onClose(): void }) {
  return (
    <Sheet name="Snooze" className="ask" onClose={onClose}>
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
    </Sheet>
  );
}
