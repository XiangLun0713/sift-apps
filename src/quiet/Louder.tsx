import './quiet.css';
import { useMemo, useSyncExternalStore } from 'react';
import { num } from '../bits';
import type { ChangedFile } from '../model';
import type { Stop } from '../reading';
import { changedIn, rowsOf } from './lay';

/** Whether quiet lines have their colours too. Kept until Sift closes, on the page itself, so that no file is drawn again for it. */
const isLoud = () => document.documentElement.hasAttribute('data-loud');
const listeners = new Set<() => void>();
const subscribe = (then: () => void) => {
  listeners.add(then);
  return () => void listeners.delete(then);
};
export function flipLoud() {
  document.documentElement.toggleAttribute('data-loud');
  for (const l of listeners) l();
}

/** The quiet lines of a file. One that a question or a place is about has its colour. */
function quietIn(f: ChangedFile, stops: Stop[]): number {
  const here = stops.filter((s) => s.path === f.path);
  const asked = (n: number | undefined) => n !== undefined && here.some((s) => n >= s.line && n < s.line + s.lines);
  return rowsOf(f).reduce(
    (sum, r) => ('gap' in r || !r.quiet || asked(r.right?.new) ? sum : sum + changedIn(r).length),
    0,
  );
}

/** Says how many lines lost their colour, and gives it back. */
export function Louder({ files, stops }: { files: ChangedFile[]; stops: Stop[] }) {
  const loud = useSyncExternalStore(subscribe, isLoud);
  const n = useMemo(() => files.reduce((sum, f) => sum + quietIn(f, stops), 0), [files, stops]);
  if (!n) return null;
  return (
    <button
      type="button"
      className="btn sm bare louder"
      aria-pressed={!loud}
      title="These lines only moved, stand further in or out, or have another name"
      onClick={flipLoud}
    >
      {num(n)} quiet {n === 1 ? 'line' : 'lines'}
      {loud ? ', in colour' : ''}
    </button>
  );
}
