import { type RefObject, useEffect } from 'react';
import { PARTS } from '../diff/held';
import { fileKey, type Pr } from '../model';
import { allRows, covered } from '../reading-aids/rows';
import { see } from './seen';

/** How often Sift looks at what is on screen, in milliseconds. */
const LOOK = 400;
/** How long a line has to stay on screen before it counts, in milliseconds. In less, nobody has read a screen of code. */
const STAY = 2_000;
type Line = { path: string; line: string };

/** The changed lines you can see now, each with its file. One that is not drawn has no row, so it never counts. A line counts when its middle is in view, because a long one may never fit. */
function look(pane: HTMLElement, pr: Pr): Line[] {
  const all: Line[] = [];
  const box = pane.getBoundingClientRect();
  const top = box.top + covered(pane);
  for (const f of pane.querySelectorAll<HTMLElement>('.f')) {
    const at = f.getBoundingClientRect();
    if (at.bottom < top) continue;
    if (at.top > box.bottom) break;
    const path = pr.files?.[Number(f.id.slice(1))]?.path;
    if (!path) continue;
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
    for (const line of lines) all.push({ path, line });
  }
  return all;
}

/** Since when each line has stood on the screen without a break, for the version of the PR that shows. */
const stays = { of: '', since: new Map<string, Line & { at: number }>() };
/** Notes what stands on the screen. What went out of sight begins again. */
function note(pane: HTMLElement, pr: Pr, now: number) {
  const of = fileKey(pr.raw);
  const had = stays.of === of ? stays.since : new Map<string, Line & { at: number }>();
  stays.of = of;
  stays.since = new Map(
    look(pane, pr).map(({ path, line }) => {
      const name = `${path}|${line}`;
      return [name, had.get(name) ?? { path, line, at: now }];
    }),
  );
}
/** Counts what has stood there long enough. */
function count(of: string, now: number) {
  const done = new Map<string, string[]>();
  for (const { path, line, at } of stays.of === of ? stays.since.values() : [])
    if (now - at >= STAY) done.set(path, [...(done.get(path) ?? []), line]);
  for (const [path, lines] of done) see(of, path, lines);
}

/** Counts what has stayed until this moment, for a press that asks what you have seen. */
export function lookNow(pane: HTMLElement | null, pr: Pr) {
  if (!pane?.checkVisibility({ visibilityProperty: true })) return;
  const now = Date.now();
  note(pane, pr, now);
  count(fileKey(pr.raw), now);
}

/** Notes which changed lines stayed on screen. What only flies past does not count. A single commit is not the PR. */
export function useSeen(pr: Pr, pane: RefObject<HTMLElement | null>, off: boolean) {
  useEffect(() => {
    if (off) return stays.since.clear();
    let done = '';
    const t = setInterval(() => {
      const d = pane.current;
      // A layout can hide the code, or a sheet can lie over it, and then nobody reads it.
      if (!d?.checkVisibility({ visibilityProperty: true }) || document.querySelector('dialog[open]')) {
        stays.since.clear();
        done = '';
        return;
      }
      const now = Date.now();
      // Lines can be drawn after you stopped, in just the room that was kept for them.
      const rows = allRows(d);
      // In focus mode another place can stand there, as tall as the one before.
      const first = `${rows[0]?.closest('.f')?.id} ${rows[0]?.dataset.row}`;
      const parts = d.querySelectorAll(`.${PARTS}`).length;
      const place = `${d.scrollTop} ${d.scrollHeight} ${d.clientHeight} ${rows.length} ${parts} ${first}`;
      // Measuring the lines is the slow part, so it is done only when something moved.
      if (place !== done) note(d, pr, now);
      done = place;
      count(fileKey(pr.raw), now);
    }, LOOK);
    return () => clearInterval(t);
  }, [pr, pane, off]);
  // Another page may stand there next, and coming back begins again.
  useEffect(() => () => stays.since.clear(), []);
}
