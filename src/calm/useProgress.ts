import { useMemo, useSyncExternalStore } from 'react';
import type { Reading } from '../app/useReading';
import type { Pr } from '../model';
import { seenVersion, subscribe } from '../questions/seen';
import { kindOf } from '../risk';
import { partsOf, readOf } from './progress';

/** What of a PR has really been on your screen, now. */
export function useProgress({ reading }: { reading: Reading }, pr: Pr) {
  const { since, changes, steps, viewed } = reading;
  const version = useSyncExternalStore(subscribe, seenVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files are what it reads, and a PR is a new object at every sync
  const parts = useMemo(() => partsOf(pr, { since, changes, steps }), [pr.files, since, changes, steps]);
  // It counts every changed line, and this is asked again at every key.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version means that more was seen, which only `readOf` can tell
  const p = useMemo(() => readOf(pr, parts, viewed), [pr.key, pr.raw.headRefOid, parts, viewed, version]);
  const generated = (pr.files ?? []).filter(
    (f) => kindOf(f.path) === 'generated' && (!changes || changes.files.has(f.path)),
  ).length;
  return { ...p, generated, done: p.unread === 0 };
}
