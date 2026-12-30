import { num } from '../bits';
import type { Unasked } from '../gaps/unasked';
import { Key } from '../Key';
import { DECIDE, type Step } from './useSteps';

type BarProps = {
  steps: Step[];
  /** Empty before the first place. */
  here: string;
  open: string[];
  /** The code that none of them is about. */
  rest: Unasked | null;
  onClose(): void;
};
/** Takes the place of the title bar in focus mode: a bar for each place in this PR, and the way out. Nothing of the queue. */
export function PlacesBar({ steps, here, open, rest, onClose }: BarProps) {
  const at = here === DECIDE ? steps.length : steps.findIndex((s) => s.id === here);
  const more = rest && `and ${num(rest.lines)} ${rest.lines === 1 ? 'line' : 'lines'} nobody asked about`;
  return (
    <header className="ft focusing" data-tauri-drag-region>
      <span className="sp" />
      <nav
        className="bars"
        aria-label={`Place ${Math.min(at + 1, steps.length)} of ${steps.length}${more ? `, ${more}` : ''}`}
      >
        {steps.map((s, i) => (
          <i key={s.id} className={i === at ? 'cur' : i > at ? '' : open.includes(s.id) ? 'open' : 'done'} />
        ))}
        {rest && (
          <i className="rest" style={{ flexGrow: (steps.length * rest.lines) / Math.max(1, rest.of - rest.lines) }} />
        )}
      </nav>
      {more && at < steps.length && (
        <span className="andrest" aria-hidden="true">
          {more}
        </span>
      )}
      <span className="sp" />
      <button type="button" className="btn bare" onClick={onClose}>
        Leave <Key id="close" />
      </button>
    </header>
  );
}
