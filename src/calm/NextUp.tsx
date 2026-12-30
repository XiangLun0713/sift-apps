import type { Sift } from '../app/useSift';
import { Key } from '../Key';

/** The one that comes after this, by its name, where no list is in sight to say so. */
export function NextUp({ sift: { rows, claude, moves, layout, calm } }: { sift: Sift }) {
  if (!layout.sheet || !calm.beside || rows.running) return null;
  const next = rows.ids[rows.ids.indexOf(rows.selected ?? '') + 1];
  if (!next) return null;
  const stack = rows.queued.find((i) => `stack:${i.id}` === next);
  const title = stack
    ? (claude.stacks[stack.id]?.title ?? stack.prs[0]!.title)
    : rows.shown
        .flatMap((s) => s.items)
        .flatMap((i) => i.prs)
        .find((p) => p.key === next)?.title;
  return title ? (
    <button type="button" className="btn bare nextup" onClick={() => moves.step(1)}>
      Next: {title} <Key id="nextPr" />
    </button>
  ) : null;
}
