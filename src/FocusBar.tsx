import { DECIDE, type Step } from './calm/useSteps';
import type { Focus } from './focus';
import { Key } from './Key';

type EndProps = { focus: Focus; done: Record<string, string>; left: number; onClose(): void };
export function FocusEnd({ focus, done, left, onClose }: EndProps) {
  const counts = Map.groupBy(focus.set, (k) => done[k] ?? 'Skipped');
  return (
    <dialog open id="focus" aria-label="Focus mode">
      <div className="ft" data-tauri-drag-region />
      <div className="start">
        <h1>That's the set</h1>
        <p className="mid">
          {[...counts].map(([what, keys]) => `${keys.length} ${what.toLowerCase()}`).join(', ')}. {left} left in the
          queue.
        </p>
        <div className="times">
          <button type="button" style={{ minWidth: 0 }} onClick={onClose}>
            Back to the queue <Key id="go" />
          </button>
        </div>
      </div>
    </dialog>
  );
}

type BarProps = { steps: Step[]; /** Empty before the first place. */ here: string; open: string[]; onClose(): void };
/** Takes the place of the title bar in focus mode: a bar for each place in this PR, and the way out. Nothing of the queue. */
export function FocusBar({ steps, here, open, onClose }: BarProps) {
  const at = here === DECIDE ? steps.length : steps.findIndex((s) => s.id === here);
  return (
    <header className="ft focusing" data-tauri-drag-region>
      <span className="sp" />
      <nav className="bars" aria-label={`Place ${Math.min(at + 1, steps.length)} of ${steps.length}`}>
        {steps.map((s, i) => (
          <i key={s.id} className={i === at ? 'cur' : i > at ? '' : open.includes(s.id) ? 'open' : 'done'} />
        ))}
      </nav>
      <span className="sp" />
      <button type="button" className="btn bare" onClick={onClose}>
        Leave <Key id="close" />
      </button>
    </header>
  );
}
