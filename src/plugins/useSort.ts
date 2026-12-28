import { type PointerEvent as Press, useState } from 'react';

/** Under this many pixels it is a click. */
const NEAR = 6;
/** So close to the edge of the page, it scrolls. */
const EDGE = 40;
/** Where a line would land: before or after another one. */
type Drop = { id: string; near?: string; after?: boolean };
export type Sort = ReturnType<typeof useSort>;

/** Drags a plugin past the others by its handle. Esc lets go without moving it. */
export function useSort(move: (id: string, near: string, after: boolean) => void) {
  const [over, setOver] = useState<Drop | null>(null);
  const start = (id: string) => (e: Press<HTMLElement>) => {
    if (e.button) return;
    const page = e.currentTarget.closest('.scroll');
    const from = e.clientY;
    let y = from;
    let at: Drop | null = null;
    const look = () => {
      // Only the height counts, so the pointer need not stay on the lines.
      const lines = [...document.querySelectorAll<HTMLElement>('[data-plugin]')];
      const line = lines.find((l) => l.getBoundingClientRect().bottom > y) ?? lines.at(-1);
      const near = line?.dataset.plugin;
      if (!line || !near) return;
      const { top, height } = line.getBoundingClientRect();
      const next = near === id ? { id } : { id, near, after: y > top + height / 2 };
      if (at?.near !== next.near || at?.after !== next.after || !at) setOver(next);
      at = next;
    };
    const roll = setInterval(() => {
      if (!at || !page) return;
      const { top, bottom } = page.getBoundingClientRect();
      const by = y < top + EDGE ? -12 : y > bottom - EDGE ? 12 : 0;
      if (by) {
        page.scrollBy(0, by);
        look();
      }
    }, 16);
    const go = (m: PointerEvent) => {
      y = m.clientY;
      if (!at && Math.abs(y - from) < NEAR) return;
      document.body.classList.add('dragging');
      look();
    };
    const stop = () => {
      clearInterval(roll);
      setOver(null);
      document.body.classList.remove('dragging');
      removeEventListener('pointermove', go);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', stop);
      removeEventListener('blur', stop);
      removeEventListener('keydown', key, true);
    };
    const end = () => {
      stop();
      if (at?.near) move(id, at.near, !!at.after);
    };
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !at) return;
      k.preventDefault();
      k.stopPropagation();
      stop();
    };
    addEventListener('pointermove', go);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', stop);
    addEventListener('blur', stop);
    addEventListener('keydown', key, true);
  };
  /** How the line of this plugin looks while another one is dragged over it. */
  const look = (id: string) =>
    over?.id === id ? ' moving' : over?.near === id ? ` drop${over.after ? ' below' : ''}` : '';
  return { start, look };
}
