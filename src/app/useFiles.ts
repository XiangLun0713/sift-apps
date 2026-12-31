import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { type ChangedFile, changesKey, keyOf, type RawPr } from '../model';
import { nameFiles } from '../rated';
import { reviewedAt } from '../since';
import { arrive } from './arrived';
import { inTurn } from './inTurn';

/** How long the first answers are gathered. Stored files are there well before that, and GitHub takes longer. */
const SOON = 300;
/** How many are asked for at once. Each keeps a thread of the Rust side while it waits for GitHub, and drafts need some too. */
const AT_ONCE = 12;
type Files = Record<string, ChangedFile[]>;

/** The changed files of every PR on hand, now and as you last reviewed them. What failed is asked for again when `checked` goes up. */
export function useFiles(wanted: RawPr[], checked: number, me: string, say: (m: unknown) => void) {
  const [files, setFiles] = useState<Files>({});
  /** Why a version could not be read, until it is asked for again. */
  const [failed, setFailed] = useState<Record<string, string>>({});
  const asking = useRef(new Set<string>());
  /** Here, and not shown yet. */
  const came = useRef<Files>({});
  const inFront = useRef('');
  /** Those you were told about. They are asked for again with each check, and once is enough. */
  const told = useRef(new Set<string>());
  const [turns] = useState(() => inTurn(AT_ONCE));
  const show = useCallback((key?: string) => {
    const now = key ? { [key]: came.current[key]! } : came.current;
    if (key ? !came.current[key] : !Object.keys(now).length) return;
    if (key) delete came.current[key];
    else came.current = {};
    setFiles((old) => ({ ...old, ...now }));
  }, []);
  /** The PR you are on does not wait for the others. */
  const goFirst = useCallback(
    (key: string) => {
      inFront.current = key;
      turns.first(key);
      show(key);
    },
    [show, turns],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- with `files`, a PR that could not be read would be asked for again without end
    const missing = wanted.filter((r) => !files[changesKey(r)] && !asking.current.has(changesKey(r)));
    if (!missing.length) return;
    for (const r of missing) asking.current.add(changesKey(r));
    const one = async (r: RawPr) => {
      const key = changesKey(r);
      const found = await nameFiles(await turns.run(key, () => api.files(r)));
      came.current[key] = found;
      arrive(key);
      if (key === inFront.current) show(key);
    };
    // One update for what is stored and one for the rest, so the list does not reorder eighty times.
    const soon = setTimeout(() => show(), SOON);
    void Promise.allSettled(missing.map(one)).then((found) => {
      clearTimeout(soon);
      const bad: Record<string, string> = {};
      for (const [i, r] of missing.entries()) {
        const x = found[i]!;
        asking.current.delete(changesKey(r));
        if (x.status === 'rejected') bad[changesKey(r)] = String(x.reason);
      }
      show();
      setFailed((old) => {
        const rest = Object.entries(old).filter(([k]) => !missing.some((r) => changesKey(r) === k));
        return { ...Object.fromEntries(rest), ...bad };
      });
      const [why] = Object.values(bad);
      if (why && Object.keys(bad).some((k) => !told.current.has(k))) say(why);
      for (const k of Object.keys(bad)) told.current.add(k);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [wanted, checked]);
  return { files, failed, goFirst, pasts: usePasts(wanted, me) };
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
