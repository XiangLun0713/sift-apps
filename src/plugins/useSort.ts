import { type PointerEvent as Press, useEffect, useRef, useState } from 'react';

/** Under this many pixels it is a click. */
const NEAR = 6;
/** So close to the edge of the page it scrolls along, and at most this many pixels at a time. */
const EDGE = 48;
const FAST = 14;

/**
 * Drags a line of a list to another place in it. The others make room while you drag, and nothing is kept until you let
 * go. Esc puts it back.
 */
export function useSort(ids: string[], onDrop: (id: string, to: number) => void) {
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  /** The click that ends a drag must not open the line as well. */
  const dragged = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => () => stop.current?.(), []);
  const start = (id: string) => (e: Press) => {
    dragged.current = false;
    if (e.button || ids.length < 2 || stop.current) return;
    const from = e.clientY;
    const pane = list.current?.closest<HTMLElement>('#brief');
    let now = ids;
    let y = from;
    let frame = 0;
    /** Its place is behind every line whose middle is above the mouse. */
    const place = () => {
      const lines = [...(list.current?.children ?? [])] as HTMLElement[];
      const others = lines.filter((l) => l.dataset.plugin !== id);
      const to = others.filter((l) => {
        const { top, height } = l.getBoundingClientRect();
        return y > top + height / 2;
      }).length;
      const next = now.filter((x) => x !== id);
      next.splice(to, 0, id);
      if (next.every((x, i) => x === now[i])) return;
      now = next;
      setDrag({ id, ids: now });
    };
    const scroll = () => {
      frame = requestAnimationFrame(scroll);
      if (!pane) return;
      const { top, bottom } = pane.getBoundingClientRect();
      const by = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
      if (!by) return;
      pane.scrollTop += Math.max(-FAST, Math.min(FAST, by / 3));
      place();
    };
    const move = (m: PointerEvent) => {
      y = m.clientY;
      if (!dragged.current) {
        if (Math.abs(y - from) < NEAR) return;
        dragged.current = true;
        document.body.classList.add('dragging');
        setDrag({ id, ids: now });
        frame = requestAnimationFrame(scroll);
      }
      place();
    };
    const end = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      document.body.classList.remove('dragging');
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', end);
      removeEventListener('blur', end);
      removeEventListener('keydown', key, true);
      setDrag(null);
    };
    const up = () => {
      const moved = dragged.current;
      end();
      if (moved && now.indexOf(id) !== ids.indexOf(id)) drop.current(id, now.indexOf(id));
    };
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !dragged.current) return;
      k.preventDefault();
      k.stopPropagation();
      end();
    };
    stop.current = end;
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', end);
    addEventListener('blur', end);
    addEventListener('keydown', key, true);
  };
  return { list, start, dragged, held: drag?.id ?? null, ids: drag?.ids ?? ids };
}
