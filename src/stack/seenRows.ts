import { fileKey, type RawPr } from '../model';
import type { Line } from '../questions/useSeen';
import { covered } from '../reading-aids/rows';
import type { Laid } from './rows';

/** The rows of the whole stack that are in view, each for the PRs whose lines are on it. */
export function lookAt(pane: HTMLElement, laid: Laid, prs: RawPr[]): Line[] {
  const all: Line[] = [];
  const box = pane.getBoundingClientRect();
  const top = box.top + covered(pane);
  for (const f of pane.querySelectorAll('.f')) {
    const at = f.getBoundingClientRect();
    if (at.bottom < top) continue;
    if (at.top > box.bottom) break;
    for (const row of f.querySelectorAll<HTMLElement>('[data-row]')) {
      const r = row.getBoundingClientRect();
      const middle = (r.top + r.bottom) / 2;
      if (middle > box.bottom) break;
      if (middle < top) continue;
      for (const s of laid.on.get(row.dataset.row!) ?? [])
        all.push({ of: fileKey(prs[s.layer]!), path: s.path, line: s.name });
    }
  }
  return all;
}
