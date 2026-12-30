import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { type ChangedFile, fileKey, keyOf, type RawPr } from '../model';
import { reviewedAt } from '../since';

/** The changed files of every PR on hand, now and as you last reviewed them. */
export function useFiles(wanted: RawPr[], me: string, say: (m: unknown) => void) {
  const [files, setFiles] = useState<Record<string, ChangedFile[]>>({});
  const asking = useRef(new Set<string>());
  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- with `files`, a PR that could not be read would be asked for again without end
    const missing = wanted.filter((r) => !files[fileKey(r)] && !asking.current.has(fileKey(r)));
    if (!missing.length) return;
    for (const r of missing) asking.current.add(fileKey(r));
    // One update for all of them, so the list does not reorder eighty times.
    void Promise.allSettled(missing.map((r) => api.files(r).then((f) => [fileKey(r), f] as const))).then((found) => {
      for (const r of missing) asking.current.delete(fileKey(r));
      const good = found.filter((x) => x.status === 'fulfilled').map((x) => x.value);
      if (live || good.length) setFiles((old) => ({ ...old, ...Object.fromEntries(good) }));
      const bad = found.find((x) => x.status === 'rejected');
      if (bad) say(bad.reason);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [wanted]);
  return { files, pasts: usePasts(wanted, me) };
}

/** The files of each PR as you last reviewed them. Null when GitHub no longer has them. */
export function usePasts(wanted: RawPr[], me: string) {
  const [pasts, setPasts] = useState<Record<string, ChangedFile[] | null>>({});
  const asking = useRef(new Set<string>());
  useEffect(() => {
    if (!me) return;
    for (const r of wanted) {
      const oid = reviewedAt(r, me);
      const key = `past:${keyOf(r)}@${oid}`;
      if (!oid || asking.current.has(key)) continue;
      asking.current.add(key);
      const put = (f: ChangedFile[] | null) => setPasts((o) => ({ ...o, [key]: f }));
      api.filesAt(r, oid).then(put, () => put(null));
    }
  }, [wanted, me]);
  return pasts;
}
