import { Key } from '../Key';
import { DECIDE, type Step } from './useSteps';

type BarProps = { steps: Step[]; /** Empty before the first place. */ here: string; open: string[]; onClose(): void };
/** Takes the place of the title bar in focus mode: a bar for each place in this PR, and the way out. Nothing of the queue. */
export function PlacesBar({ steps, here, open, onClose }: BarProps) {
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
