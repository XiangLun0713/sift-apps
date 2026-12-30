import { type KeyboardEvent, useEffect, useRef } from 'react';

type Props = {
  open: boolean;
  close(): void;
  /** One step back with esc, for choices inside a choice. True when there was one, and the menu then stays open. */
  back?(): boolean;
};
/**
 * How every menu behaves: ↑ and ↓ go around in it, esc gives the cursor back to its button, and a press beside it or
 * another size of the window closes it. `box` holds the button and the menu.
 */
export function useMenu<Box extends HTMLElement>({ open, close, back }: Props) {
  const box = useRef<Box>(null);
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const shut = () => latest.current();
    const beside = (e: PointerEvent) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) shut();
    };
    addEventListener('pointerdown', beside, true);
    addEventListener('resize', shut);
    return () => {
      removeEventListener('pointerdown', beside, true);
      removeEventListener('resize', shut);
    };
  }, [open]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open || e.metaKey) return;
    // While it is open, no key may reach the PR behind it.
    e.stopPropagation();
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      if (back?.()) return;
      close();
      button.current?.focus();
    } else if (e.key === 'Tab') close();
    else if (by) {
      e.preventDefault();
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])];
      const now = all.indexOf(document.activeElement as HTMLElement);
      all[(now + by + all.length) % all.length]?.focus();
    }
  };
  return { box, button, onKeyDown };
}
