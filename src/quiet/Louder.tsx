import './quiet.css';
import { useSyncExternalStore } from 'react';
import { num } from '../bits';
import type { ChangedFile } from '../model';
import { tally } from './lay';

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

/** Says how many lines lost their colour, and gives it back. */
export function Louder({ files }: { files: ChangedFile[] }) {
  const loud = useSyncExternalStore(subscribe, isLoud);
  const n = files.reduce((sum, f) => sum + tally(f).quiet, 0);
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
