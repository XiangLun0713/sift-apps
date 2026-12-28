import { useEffect, useRef } from 'react';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import type { Arranged } from './arrange';

/** Where the list is a strip, it has a place of its own over the rest. It keeps its width while it is away. */
export function laid(to: Arranged, width: number, over: boolean): Arranged {
  const box = { left: '0px', top: '0px', width: `min(${width}px,80vw)`, height: '100%' };
  return {
    ...to,
    bar: { ...to.bar, pad: 'var(--space-3)' },
    spots: to.spots.map((s) => (s.id === 'list' ? { ...s, area: 'over', box, right: true, shown: over } : s)),
  };
}

/** What lies behind the list while it is over the rest. The list goes with a press beside it, with esc, or once you pick a PR. */
export function Laid({ sift: { layout, sheet } }: { sift: Sift }) {
  const { over, lay } = layout;
  const latest = useRef(sheet.panel);
  latest.current = sheet.panel;
  useEffect(() => {
    if (!over) return;
    onceDrawn(() => document.querySelector<HTMLElement>('#rows [aria-current=true]')?.focus());
    const key = (e: KeyboardEvent) => {
      // A sheet or a menu that was opened from the list goes first.
      if (e.key !== 'Escape' || latest.current || document.querySelector('#list .pop, .hand .pop')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      lay(false);
      onceDrawn(() => document.querySelector<HTMLElement>('.rail[data-place=left]')?.focus());
    };
    // The row you are on changes nothing, but it is picked all the same.
    const press = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('#rows .row')) lay(false);
    };
    addEventListener('keydown', key, true);
    addEventListener('click', press);
    return () => {
      removeEventListener('keydown', key, true);
      removeEventListener('click', press);
    };
  }, [over, lay]);
  if (!over) return null;
  return <button type="button" className="aside" aria-label="Fold the list" onClick={() => lay(false)} />;
}
