import { useEffect, useMemo } from 'react';
import type { Rows } from '../app/useRows';
import { onlyGone } from '../map/names';
import type { ChangedFile } from '../model';
import { lay } from './lay';
import { orderOf } from './order';

/** You often go to the next one, and now and then over it. */
const AHEAD = 2;
/** Longer than the time between two presses when you run down the list. */
const CALM = 300;

/** The files of the PRs that come after this one in the list. None before you are in one, because opening Sift comes first. */
export function nextFiles(shown: Rows['shown'], key?: string): ChangedFile[][] {
  const all = shown.flatMap((s) => s.items.flatMap((i) => i.prs));
  const at = all.findIndex((p) => p.key === key && p.files);
  if (at < 0) return [];
  return all.slice(at + 1, at + 1 + AHEAD).flatMap((p) => (p.files?.length ? [p.files] : []));
}

/**
 * Lays out the next PRs of the list while you read this one. In a PR with hundreds of files that takes longer than
 * drawing it, and without this you would wait for it on the way there.
 */
export function useAhead({ shown, pr }: Rows) {
  const key = pr?.key;
  const next = useMemo(() => nextFiles(shown, key), [shown, key]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    // One at a time, so that a key you press waits for one of them at most.
    const after = ([files, ...rest]: ChangedFile[][]) => {
      if (!files) return;
      t = setTimeout(() => {
        lay(files);
        onlyGone(files, orderOf(files));
        after(rest);
      }, CALM);
    };
    after(next);
    return () => clearTimeout(t);
  }, [next]);
}
