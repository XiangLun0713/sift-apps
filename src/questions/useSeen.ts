import { type RefObject, useEffect } from 'react';
import { PARTS } from '../diff/held';
import { fileKey, type Pr, type RawPr } from '../model';
import { allRows, covered } from '../reading-aids/rows';
import { see } from './seen';

/** How often Sift looks at what is on screen, in milliseconds. */
const LOOK = 400;

/** The changed lines you can see now, by file. One that is not drawn has no row, so it never counts. A line counts when its middle is in view, because a long one may never fit. */
export function look(pane: HTMLElement, fileOf: (index: number) => { pr: RawPr; path: string } | undefined) {
  const box = pane.getBoundingClientRect();
  const top = box.top + covered(pane);
  for (const f of pane.querySelectorAll<HTMLElement>('.f')) {
    const at = f.getBoundingClientRect();
    if (at.bottom < top) continue;
    if (at.top > box.bottom) return;
    const file = fileOf(Number(f.id.slice(1)));
    if (!file) continue;
    const lines: string[] = [];
    for (const row of allRows(f)) {
      const r = row.getBoundingClientRect();
      const middle = (r.top + r.bottom) / 2;
      if (middle > box.bottom) break;
      if (middle < top) continue;
      for (const n of row.querySelectorAll<HTMLElement>('i.a[data-line], i.d[data-line]'))
        lines.push(`${n.dataset.side}${n.dataset.line}`);
      for (const n of row.querySelectorAll<HTMLElement>('i[data-gone]')) lines.push(n.dataset.gone!);
    }
    // A part of a page is seen when half of it is, or when it fills the view.
    for (const part of f.querySelectorAll<HTMLElement>(`.${PARTS}[data-lines]`)) {
      const r = part.getBoundingClientRect();
      const inView = Math.min(r.bottom, box.bottom) - Math.max(r.top, top);
      if (inView > 0 && inView >= Math.min(r.height, box.bottom - top) / 2)
        lines.push(...part.dataset.lines!.split(' ').filter(Boolean));
    }
    see(fileKey(file.pr), file.path, lines);
  }
}
const ofPr = (pr: Pr) => (index: number) => {
  const path = pr.files?.[index]?.path;
  return path ? { pr: pr.raw, path } : undefined;
};

/** Notes what is on screen at this moment, for a press that asks what you have seen. */
export function lookNow(pane: HTMLElement | null, pr: Pr) {
  if (pane?.checkVisibility({ visibilityProperty: true })) look(pane, ofPr(pr));
}

/** Notes which changed lines have been on screen. What only flies past does not count. A single commit is not the PR. */
export function useSeen(pr: Pr, pane: RefObject<HTMLElement | null>, off: boolean) {
  useEffect(() => {
    if (off) return;
    let last = { top: -1, height: 0 };
    let done = '';
    const t = setInterval(() => {
      const d = pane.current;
      // A layout can hide the code, and then nothing of it is on screen.
      if (!d?.checkVisibility({ visibilityProperty: true })) return;
      const now = { top: d.scrollTop, height: d.scrollHeight };
      const flew = last.top < 0 || Math.abs(now.top - last.top) > d.clientHeight / 2;
      last = now;
      // Lines can be drawn after you stopped, in just the room that was kept for them.
      const rows = allRows(d);
      // In focus mode another place can stand there, as tall as the one before.
      const first = `${rows[0]?.closest('.f')?.id} ${rows[0]?.dataset.row}`;
      const parts = d.querySelectorAll(`.${PARTS}`).length;
      const place = `${now.top} ${now.height} ${d.clientHeight} ${rows.length} ${parts} ${first}`;
      if (flew || place === done) return;
      done = place;
      look(d, ofPr(pr));
    }, LOOK);
    return () => clearInterval(t);
  }, [pr, pane, off]);
}
