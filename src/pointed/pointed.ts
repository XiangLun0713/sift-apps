import type { Pr } from '../model';
import type { LineAt } from '../reading-aids/rows';
import type { Since, Step } from '../since';

/** A line you commented on that the author changed. `now` is null when it is gone, and `line` is then where it stood. */
export type Pointed = { id: string; line: LineAt; said: string; now: string | null };

/** What the author changed in one go around this step: the lines with nothing unchanged in between. */
function around(steps: Step[], i: number): Step[] {
  let [from, to] = [i, i + 1];
  while (from > 0 && !steps[from]!.cut && steps[from - 1]!.line.type !== ' ') from--;
  while (to < steps.length && !steps[to]!.cut && steps[to]!.line.type !== ' ') to++;
  return steps.slice(from, to);
}

/**
 * The lines you pointed at in your last review that are different now. Only comments written on that very version count,
 * because only that one is compared with the code of today. What nobody can know is left out.
 */
export function pointedAt(pr: Pr, me: string, reviewed: string, { files, gone }: Since): Pointed[] {
  return pr.raw.reviewThreads.nodes.flatMap(({ id, path, originalLine, diffSide, comments }): Pointed[] => {
    const [first] = comments.nodes;
    if (first?.author?.login !== me || first.originalCommit?.oid !== reviewed) return [];
    if (!originalLine || diffSide !== 'RIGHT') return [];
    const one = { id, said: first.bodyText };
    const steps = files.get(path);
    if (gone.includes(path) || !steps || steps === 'whole') return [];
    const i = steps.findIndex((s) => s.line.type === '-' && s.line.old === originalLine);
    if (i < 0) return [];
    const run = around(steps, i);
    const before = run.filter((s) => s.line.type === '-').findIndex((s) => s.line.old === originalLine);
    const added = run.filter((s) => s.line.type === '+');
    // The lines of a change stand in the same order before and after it.
    const now = added[Math.min(before, added.length - 1)];
    return now
      ? [{ ...one, line: { path, n: now.line.new, side: 'new' }, now: now.line.text.trim() }]
      : [{ ...one, line: { path, n: originalLine, side: 'old' }, now: null }];
  });
}

/** Only what happened. Whether it is right is for you to say. */
export function pointedWords(author: string, all: Pointed[]) {
  const did = all.every((p) => p.now === null) ? 'took out' : 'changed';
  return `${author} ${did} ${all.length === 1 ? 'the line' : `${all.length} lines`} you pointed at`;
}
