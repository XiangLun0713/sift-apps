import { filesIn, heldOf, isClosed, isUndrawn, standsFor, UNDRAWN } from '../diff/held';
import type { Row } from '../patch';
import { covered } from '../reading-aids/rows';
import { rowOf, type Seg, type Strip, xOf } from './strip';

const placesIn = (file: Element) =>
  file.querySelectorAll<HTMLElement>(`.l2, .${UNDRAWN}, .closedcode[data-from], .mdp[data-at]`);
const numberOf = (file: Element) => Number(file.id.slice(1));
const atOf = (row: Row | undefined) => (row && !('gap' in row) ? row.at : undefined);
const kept = (e: HTMLElement) => (isUndrawn(e) || isClosed(e) ? standsFor(e) : null);

/** Where a height on the screen falls on the map, in pixels. */
export function spotOf(pane: HTMLElement, strip: Strip, y: number): number | null {
  const files = filesIn(pane);
  // They stand one below the other, so half of them can be left out at each look.
  let [a, b] = [0, files.length - 1];
  while (a < b) {
    const mid = (a + b + 1) >> 1;
    if (files[mid]!.getBoundingClientRect().top <= y) a = mid;
    else b = mid - 1;
  }
  const f = files[a];
  const seg = f && strip.segs.find((s) => s.file === numberOf(f));
  if (!f || !seg) return null;
  const box = f.getBoundingClientRect();
  const part = Math.max(0, Math.min(1, (y - box.top) / box.height));
  const rows = placesIn(f);
  if (!rows.length || part === 1) return seg.x + seg.w * part;
  let [lo, hi] = [0, rows.length - 1];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid]!.getBoundingClientRect().top <= y) lo = mid;
    else hi = mid - 1;
  }
  const e = rows[lo]!;
  const here = e.getBoundingClientRect();
  if (here.top > y) return seg.x;
  const lines = kept(e);
  const line = lines?.[Math.floor(((y - here.top) / here.height) * lines.length)]?.row;
  const at = lines ? atOf(line) : Number(e.dataset.at);
  return at === undefined || Number.isNaN(at) ? null : xOf(seg, rowOf(seg, at));
}

/** Puts a row at the top of the view, below the headers. Lines that are not drawn have a height that is close to theirs. */
export function scrollToRow(pane: HTMLElement, seg: Seg, k: number) {
  const f = filesIn(pane).find((e) => numberOf(e) === seg.file);
  if (!f) return;
  const at = seg.rows[k]?.at ?? 0;
  let top = f.getBoundingClientRect().top;
  if (heldOf(f))
    for (const e of placesIn(f)) {
      const box = e.getBoundingClientRect();
      const lines = kept(e);
      if (lines) {
        const i = lines.findIndex(({ row }) => (atOf(row) ?? -1) >= at);
        if (i < 0) continue;
        top = box.top + (box.height * i) / lines.length;
        break;
      }
      if (Number(e.dataset.at) < at - 0.00006) continue;
      ({ top } = box);
      break;
    }
  pane.scrollTop += top - pane.getBoundingClientRect().top - covered(pane);
}
