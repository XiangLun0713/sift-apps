import { type PointerEvent as Press, useRef } from 'react';
import type { Shell } from '../shell/useShell';
import { isCore, type Place, type Way } from './layouts';

/** Under this many pixels it is a click. */
const NEAR = 6;
/** Where a panel would land: in a place, or in the brief, and beside which other one. */
export type Drop = { to: Place | 'brief'; near?: { id: string; after: boolean } };

/** Beside the code only near its edges. In the middle of it, a section goes to the bottom, under the code. */
const EDGE = 0.25;

function target(x: number, y: number, id: string, way: Way): Drop | null {
  const e = document.elementFromPoint(x, y);
  const empty = e?.closest<HTMLElement>('[data-drop]');
  if (empty) return { to: empty.dataset.drop as Place };
  const panel = e?.closest<HTMLElement>('[data-panel]');
  const other = panel?.dataset.panel;
  if (!panel || !other) return null;
  if (other === 'brief' && !isCore(id)) {
    const sec = e?.closest<HTMLElement>('[data-sec]');
    if (!sec) return { to: 'brief' };
    if (sec.dataset.sec === id) return null;
    const { top, height } = sec.getBoundingClientRect();
    return { to: 'brief', near: { id: sec.dataset.sec!, after: y > top + height / 2 } };
  }
  if (other === id) return null;
  const to = panel.dataset.place as Place;
  const box = panel.getBoundingClientRect();
  const row = to === 'bottom' || (to === 'middle' && way !== 'over');
  const far = row ? (x - box.left) / box.width : (y - box.top) / box.height;
  if (other === 'code' && to !== 'bottom' && !isCore(id) && far > EDGE && far < 1 - EDGE) return { to: 'bottom' };
  return { to, near: { id: other, after: far > 0.5 } };
}
const same = (a: Drop | null, b: Drop | null) =>
  a?.to === b?.to && a?.near?.id === b?.near?.id && a?.near?.after === b?.near?.after;

/** Drags a panel or a section by its name. Esc lets go without moving it. */
export function useDrag(setOver: Shell['setOver'], way: Way, onDrop: (id: string, at: Drop) => void) {
  /** The click that ends a drag must not press the name as well. */
  const dragged = useRef(false);
  const start = (id: string) => (e: Press) => {
    dragged.current = false;
    if (e.button) return;
    const from = { x: e.clientX, y: e.clientY };
    let at: Drop | null = null;
    const show = (next: Drop | null) => {
      if (!same(next, at)) setOver({ id, at: next });
      at = next;
    };
    const move = (m: PointerEvent) => {
      if (!dragged.current && Math.hypot(m.clientX - from.x, m.clientY - from.y) < NEAR) return;
      if (!dragged.current) {
        dragged.current = true;
        document.body.classList.add('dragging');
        setOver({ id, at });
      }
      show(target(m.clientX, m.clientY, id, way));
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
      setOver(null);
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
