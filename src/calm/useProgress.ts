import { useMemo, useSyncExternalStore } from 'react';
import type { Sift } from '../app/useSift';
import { fileKey, type Pr } from '../model';
import { notShown, progress, seenVersion, subscribe, toSee } from '../questions/seen';
import { kindOf } from '../risk';

/** What of a PR has really been on your screen, now. */
export function useProgress({ reading }: Sift, pr: Pr) {
  const version = useSyncExternalStore(subscribe, seenVersion);
  const { files, hidden, generated } = useMemo(() => {
    const all = pr.files ?? [];
    const made = all.filter(
      (f) => kindOf(f.path) === 'generated' && (!reading.since || reading.since.files.has(f.path)),
    );
    return {
      files: toSee(all, reading.since),
      hidden: notShown(all, reading.since),
      generated: made.length,
    };
  }, [pr.files, reading.since]);
  const id = fileKey(pr.raw);
  const viewed = (path: string) => !!reading.viewed[`${pr.key}|${path}`];
  // It counts every changed line, and this is asked again at every key.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version means that more was seen, which only `progress` can tell
  const p = useMemo(() => progress(id, files, viewed), [id, files, reading.viewed, version]);
  // Only your tick says that you have read those somewhere else, and the count never says it for you.
  const unshown = hidden.filter((f) => !viewed(f.path)).map((f) => f.path);
  return {
    ...p,
    total: hidden.reduce((n, f) => n + f.lines, p.total),
    unopened: p.unopened.filter((path) => !unshown.includes(path)),
    unshown,
    generated,
    files: files.length + hidden.length,
    done: p.left.size === 0 && unshown.length === 0,
  };
}
