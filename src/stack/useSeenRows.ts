import { type RefObject, useEffect, useEffectEvent } from 'react';
import { fileKey, type RawPr } from '../model';
import { see } from '../questions/seen';
import { covered } from '../reading-aids/rows';
import type { Laid } from './rows';

/** How often Sift looks, in milliseconds, and how many looks in a row must find the code standing still. */
const LOOK = 300;
const STILL = 3;

/** Notes which rows of the whole stack are in view, each for the PRs whose lines are on it. */
export function lookAt(pane: HTMLElement, laid: Laid, prs: RawPr[]) {
  const box = pane.getBoundingClientRect();
  const top = box.top + covered(pane);
  for (const f of pane.querySelectorAll('.f')) {
    const at = f.getBoundingClientRect();
    if (at.bottom < top) continue;
    if (at.top > box.bottom) return;
    for (const row of f.querySelectorAll<HTMLElement>('[data-row]')) {
      const r = row.getBoundingClientRect();
      const middle = (r.top + r.bottom) / 2;
      if (middle > box.bottom) break;
      if (middle < top) continue;
      for (const s of laid.on.get(row.dataset.row!) ?? []) see(fileKey(prs[s.layer]!), s.path, [s.name]);
    }
  }
}

/** A place counts as read once it stood still in front of you for a moment, so going through them fast reads nothing. */
export function useSeenRows(pane: RefObject<HTMLElement | null>, on: boolean, look: () => void) {
  const lookNow = useEffectEvent(look);
  useEffect(() => {
    if (!on) return;
    let [last, still] = ['', 0];
    const t = setInterval(() => {
      const d = pane.current;
      if (!d?.checkVisibility({ visibilityProperty: true })) return;
      const now = `${d.scrollTop} ${d.scrollHeight} ${d.clientHeight}`;
      still = now === last ? still + 1 : 0;
      last = now;
      if (still === STILL) lookNow();
    }, LOOK);
    return () => clearInterval(t);
  }, [pane, on]);
}
