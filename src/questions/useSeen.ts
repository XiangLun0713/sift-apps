import { type RefObject, useEffect, useEffectEvent } from 'react';
import { PARTS } from '../diff/held';
import { fileKey, type Pr } from '../model';
import { allRows, covered } from '../reading-aids/rows';
import { see } from './seen';

/** How often Sift looks at what is on screen, in milliseconds. */
const LOOK = 400;
/** How long a line has to stay on screen before it counts, in milliseconds. In less, nobody has read a screen of code. */
const STAY = 2_000;
/** `of` is the version of the PR it is in. */
export type Line = { of: string; path: string; line: string };
type FileOf = (index: number) => { of: string; path: string } | undefined;

/** The changed lines you can see now, each with its file. One that is not drawn has no row, so it never counts. A line counts when its middle is in view, because a long one may never fit. */
export function look(pane: HTMLElement, fileOf: FileOf): Line[] {
  const all: Line[] = [];
  const box = pane.getBoundingClientRect();
  const top = box.top + covered(pane);
  for (const f of pane.querySelectorAll<HTMLElement>('.f')) {
    const at = f.getBoundingClientRect();
    if (at.bottom < top) continue;
    if (at.top > box.bottom) break;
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
    for (const line of lines) all.push({ ...file, line });
  }
  return all;
}
const ofPr = (pr: Pr): FileOf => {
  const of = fileKey(pr.raw);
  return (index) => {
    const path = pr.files?.[index]?.path;
    return path ? { of, path } : undefined;
  };
};

/** Since when each line has stood on the screen without a break. */
let since = new Map<string, Line & { at: number }>();
/** Notes what stands on the screen. What went out of sight begins again. */
function note(lines: Line[], now: number) {
  const had = since;
  since = new Map(
    lines.map((l) => {
      const name = `${l.of}|${l.path}|${l.line}`;
      return [name, had.get(name) ?? { ...l, at: now }];
    }),
  );
}
/** Counts what has stood there long enough. */
function count(now: number) {
  const done = [...since.values()].filter((l) => now - l.at >= STAY);
  for (const all of Map.groupBy(done, (l) => `${l.of}|${l.path}`).values())
    see(
      all[0]!.of,
      all[0]!.path,
      all.map((l) => l.line),
    );
}

type Look = (pane: HTMLElement) => Line[];
/** Counts what has stayed until this moment, for a press that asks what you have seen. */
export function stayedNow(pane: HTMLElement | null, look: Look) {
  if (!pane?.checkVisibility({ visibilityProperty: true })) return;
  const now = Date.now();
  note(look(pane), now);
  count(now);
}
export const lookNow = (pane: HTMLElement | null, pr: Pr) => stayedNow(pane, (d) => look(d, ofPr(pr)));

/** Notes which changed lines stayed on screen. What only flies past does not count. `what` is the code that shows, and nothing is noted without it. */
export function useStay(pane: RefObject<HTMLElement | null>, what: unknown, look: Look) {
  const lookAt = useEffectEvent(look);
  useEffect(() => {
    if (!what) return since.clear();
    let done = '';
    const t = setInterval(() => {
      const d = pane.current;
      // A layout can hide the code, or a sheet can lie over it, and then nobody reads it.
      if (!d?.checkVisibility({ visibilityProperty: true }) || document.querySelector('dialog[open]')) {
        since.clear();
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
      if (place !== done) note(lookAt(d), now);
      done = place;
      count(now);
    }, LOOK);
    return () => clearInterval(t);
  }, [what, pane]);
  // Another page may stand there next, and coming back begins again.
  useEffect(() => () => since.clear(), []);
}
/** The same for one PR. A single commit is not the PR. */
export const useSeen = (pr: Pr, pane: RefObject<HTMLElement | null>, off: boolean) =>
  useStay(pane, off ? null : pr, (d) => look(d, ofPr(pr)));
