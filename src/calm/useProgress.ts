import { useMemo, useSyncExternalStore } from 'react';
import type { Sift } from '../app/useSift';
import { fileKey, type Pr } from '../model';
import { progress, seenVersion, subscribe, toSee } from '../questions/seen';

/** What of a PR has really been on your screen, now. */
export function useProgress({ reading }: Sift, pr: Pr) {
  useSyncExternalStore(subscribe, seenVersion);
  const files = useMemo(() => toSee(pr.files ?? [], reading.since), [pr.files, reading.since]);
  const viewed = (path: string) => !!reading.viewed[`${pr.key}|${path}`];
  const p = progress(fileKey(pr.raw), files, viewed);
  return { ...p, files: files.length, done: p.left.size === 0 };
}
