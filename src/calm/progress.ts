import type { Reading } from '../app/useReading';
import { fileKey, type Pr } from '../model';
import { notShown, progress, toRead } from '../questions/seen';
import type { Step } from './useSteps';

/** What decides it: what changed since your review, whichever way the code shows now. */
type From = Pick<Reading, 'since' | 'changes'> & { steps: Step[] };
/** What there is to read in a PR, whether you did or not. Lines that are gone since your review show only beside it. */
export function partsOf(pr: Pr, { since, changes, steps }: From) {
  const all = pr.files ?? [];
  const asked = steps.flatMap((s) => (s.stop ? [s.stop] : []));
  return { ...toRead(all, changes, asked, !!since), hidden: notShown(all, changes) };
}

/** How much of that has been on your screen. Only your tick says that you have read a file somewhere else. */
export function readOf(pr: Pr, { files, hidden, quiet }: ReturnType<typeof partsOf>, viewed: Reading['viewed']) {
  const ticked = (path: string) => !!viewed[`${pr.key}|${path}`];
  const p = progress(fileKey(pr.raw), files, ticked);
  const unshown = hidden.filter((f) => !ticked(f.path));
  const names = unshown.map((f) => f.path);
  const lines = [...p.left.values()].reduce((n, l) => n + l.length, 0);
  return {
    ...p,
    total: hidden.reduce((n, f) => n + f.lines, p.total),
    unopened: p.unopened.filter((path) => !names.includes(path)),
    unshown: names,
    quiet,
    files: files.length + hidden.length,
    /** Lines that you have not seen, those that GitHub left out among them. */
    unread: unshown.reduce((n, f) => n + f.lines, lines),
  };
}

/** The same, asked once and not followed. */
export const readNow = (pr: Pr, { viewed, ...from }: From & Pick<Reading, 'viewed'>) =>
  readOf(pr, partsOf(pr, from), viewed);
