import { type PointerEvent as Press, useRef } from 'react';
import type { Shell } from '../shell/useShell';

/** Under this many pixels it is a click. */
const NEAR = 6;
type Drop = NonNullable<Shell['over']>;

/** Where a section would land: beside another one in the brief, or under the code. */
function target(x: number, y: number, id: string): Drop | null {
  const e = document.elementFromPoint(x, y);
  if (e?.closest('#code')) return { to: 'code', below: false };
  const other = e?.closest<HTMLElement>('#brief [data-sec]');
  if (!other || other.dataset.sec === id) return null;
  const { top, height } = other.getBoundingClientRect();
  return { to: other.dataset.sec!, below: y > top + height / 2 };
}

/** Drags a section by its name. Esc lets go without moving it. */
export function useDrag(setOver: Shell['setOver'], onDrop: (id: string, at: Drop) => void) {
  /** The click that ends a drag must not fold the section. */
  const dragged = useRef(false);
  const start = (id: string) => (e: Press) => {
    dragged.current = false;
    if (e.button) return;
    const from = { x: e.clientX, y: e.clientY };
    let at: Drop | null = null;
    const show = (next: Drop | null) => {
      if (next?.to !== at?.to || next?.below !== at?.below) setOver(next);
      at = next;
    };
    const move = (m: PointerEvent) => {
      if (!dragged.current && Math.hypot(m.clientX - from.x, m.clientY - from.y) < NEAR) return;
      dragged.current = true;
      document.body.classList.add('dragging');
      show(target(m.clientX, m.clientY, id));
    };
    const end = () => {
      const to = at;
      stop();
      if (to) onDrop(id, to);
    };
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !dragged.current) return;
      k.preventDefault();
      k.stopPropagation();
      stop();
    };
    const stop = () => {
      show(null);
      document.body.classList.remove('dragging');
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', stop);
      removeEventListener('blur', stop);
      removeEventListener('keydown', key, true);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', stop);
    addEventListener('blur', stop);
    addEventListener('keydown', key, true);
  };
  return { start, dragged };
}
