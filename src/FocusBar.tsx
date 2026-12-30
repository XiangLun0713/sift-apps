import { by } from './ai/services';
import { type Focus, minutes, plan } from './focus';
import type { Item, Known } from './groups';
import { Key } from './Key';
import type { Pr } from './model';

const Close = ({ onClose }: { onClose(): void }) => (
  <button type="button" className="btn bare" onClick={onClose}>
    Close <Key id="close" />
  </button>
);

type StartProps = {
  items: Item[];
  known: Known;
  done: Record<string, string>;
  onStart(set: string[]): void;
  onClose(): void;
};
export const FocusStart = ({ items, known, done, onStart, onClose }: StartProps) => (
  <dialog open id="focus" aria-label="Focus mode">
    <div className="ft" data-tauri-drag-region>
      <span className="sp" />
      <Close onClose={onClose} />
    </div>
    <div className="start">
      <h1>How long do you have?</h1>
      <p className="mid">
        Sift fills the time, starting with PRs you have seen before and the fast lane.
        <br />
        It leaves out what {by('read')} would hold and what waits on the author.
      </p>
      <div className="times">
        {[10, 20, 30, 45].map((m) => {
          const set = plan(items, m, done, known);
          return (
            <button type="button" key={m} disabled={!set.length} onClick={() => onStart(set)}>
              <b>{m} min</b>
              <span>
                {set.length} {set.length === 1 ? 'PR' : 'PRs'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  </dialog>
);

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

type BarProps = { focus: Focus; prs: Map<string, Pr>; onStep(by: 1 | -1): void; onClose(): void };
/** Takes the place of the title bar while you work through the set. */
export function FocusBar({ focus, prs, onStep, onClose }: BarProps) {
  const left = focus.set.slice(focus.at).reduce((n, k) => n + (prs.has(k) ? minutes(prs.get(k)!) : 0), 0);
  return (
    <header className="ft focusing" data-tauri-drag-region>
      <span className="mid">
        {focus.at + 1} of {focus.set.length}
      </span>
      <span className="step kj">
        <button type="button" title="Previous PR" onClick={() => onStep(-1)}>
          <Key id="previousPr" />
        </button>
        <button type="button" title="Next PR" onClick={() => onStep(1)}>
          <Key id="nextPr" />
        </button>
      </span>
      <div className="bars">
        {focus.set.map((k, i) => (
          <i key={k} className={i < focus.at ? 'done' : i === focus.at ? 'cur' : ''} />
        ))}
      </div>
      <span className="mid">about {left} min left</span>
      <span className="sp" />
      <Close onClose={onClose} />
    </header>
  );
}
