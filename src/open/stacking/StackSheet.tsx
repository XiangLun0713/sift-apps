import { useEffect, useRef } from 'react';
import { Key } from '../../Key';
import { Sheet } from '../../Sheet';
import { Choose } from './Choose';
import { LookOver } from './LookOver';
import type { Stacking } from './useStacking';

/** The place in the list that the arrows go to, `by` from the one that has the cursor. */
function walk(by: 1 | -1) {
  const all = [...document.querySelectorAll<HTMLElement>('.stacking [data-at]')];
  const at = all.indexOf(document.activeElement as HTMLElement);
  all[at < 0 ? 0 : Math.max(0, Math.min(all.length - 1, at + by))]?.focus();
}

/** A new stack: first where the layers are, then the whole result. Nothing goes out before you have seen that. */
export function StackSheet({ own, onClose }: { own: Stacking; onClose(): void }) {
  const looks = own.stage === 'look';
  const next = looks ? own.make : own.look;
  const keys = useRef({ next, looks });
  keys.current = { next, looks };
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const on = e.target instanceof HTMLElement ? e.target : document.body;
      if (e.key === 'Enter' && e.metaKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) keys.current.next();
        return;
      }
      if (keys.current.looks || e.metaKey || e.altKey || on.matches('input,textarea,select')) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      walk(e.key === 'ArrowDown' ? 1 : -1);
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  return (
    <Sheet name="Make a stack" className="ask preview edit stacking" onClose={onClose}>
      <h3>Make a stack</h3>
      {looks ? <LookOver own={own} /> : <Choose own={own} />}
      <div className="go">
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
        {looks && (
          <button type="button" className="btn" onClick={own.back}>
            Back
          </button>
        )}
        <button type="button" className="btn main" disabled={looks ? !own.ready : !own.canLook} onClick={next}>
          {looks ? 'Make the stack' : 'Look it over'} <Key id="confirm" />
        </button>
      </div>
    </Sheet>
  );
}
