import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Key } from './Key';

type Props = {
  name: string;
  id?: string;
  className?: string;
  onClose(): void;
  onKeyDown?(e: KeyboardEvent): void;
  children: ReactNode;
};
const STOPS = 'a[href],button,input,select,textarea,summary,iframe,[tabindex],[contenteditable]';
/** What Tab stops at in here, in its order. */
const stopsIn = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>(STOPS)].filter(
    (e) => e.tabIndex >= 0 && !e.matches(':disabled') && e.getClientRects().length > 0,
  );

/** Where the cursor was before the first sheet. One sheet can open from another, and that one is gone by then. */
let before: Element | null = null;
const cursor = () => {
  const now = document.activeElement;
  if (!now?.closest('.sheet')) before = now;
  return before;
};

/** Puts the cursor in the sheet, keeps Tab in it, and gives the cursor back to where it was. */
function useCursor() {
  const box = useRef<HTMLDialogElement>(null);
  // While drawing, because a text box in the sheet takes the cursor before any effect runs.
  const [from] = useState(cursor);
  useEffect(() => {
    // On the sheet itself, so that its name is read and ⏎ presses nothing yet.
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      const lost = !now || now === document.body;
      if (lost && from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, [from]);
  const keep = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.defaultPrevented || !box.current) return;
    const stops = stopsIn(box.current);
    const [first, last] = [stops[0], stops.at(-1)];
    const at = document.activeElement;
    const to = e.shiftKey ? (at === first || at === box.current) && last : at === last && first;
    if (!to) return;
    e.preventDefault();
    to.focus();
  };
  return { box, keep };
}

/** A sheet over the window. A press beside it closes it, and so does esc, which is handled for the whole window. */
export function Sheet({ name, id, className = '', onClose, onKeyDown, children }: Props) {
  const { box, keep } = useCursor();
  return (
    <div className="veil">
      {/* The second half of a double-click was meant for what opened the sheet. */}
      <button
        type="button"
        className="behind1"
        tabIndex={-1}
        aria-hidden
        onClick={(e) => {
          if (e.detail < 2) onClose();
        }}
      />
      <dialog
        ref={box}
        open
        id={id}
        className={`sheet ${className}`}
        aria-label={name}
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          keep(e);
        }}
      >
        {children}
      </dialog>
    </div>
  );
}

/** The way out of a sheet without doing anything. It stands before the other buttons at its foot. */
export const Leave = ({ onClose, says = 'Close' }: { onClose(): void; says?: string }) => (
  <button type="button" className="btn bare" onClick={onClose}>
    {says} <Key id="close" />
  </button>
);
