import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, refOf, type Score, type Sealed } from '../api';
import type { Notices } from '../app/useNotices';
import type { QueueState } from '../app/useQueue';
import { fileKey, nameOf, type Pr, type RawPr } from '../model';
import type { Verdict } from '../talk';
import { sureOf, toastWords, toGuess } from './guess';

/** A look is told this long after you stop at a PR, so that passing one costs nothing. */
const STILL = 500;

export type Guess = ReturnType<typeof useGuess>;
/** Sift's guess about each PR you may review. The window learns which way it goes only after your review is sent. */
export function useGuess({ items, guest, me, build }: QueueState, { say }: Notices) {
  const [sealed, setSealed] = useState<Record<string, Sealed>>({});
  const [score, setScore] = useState<Score>();
  /**
   * What you have opened, by version. It counts from the first moment, because everything sent after it says so. Not
   * state, because nothing on screen changes.
   */
  const looked = useRef(new Set<string>());
  /** Opened, and not told to the Rust side yet. */
  const untold = useRef(new Set<string>());
  /** Goes up with each decision, to fetch the score and the open guess. */
  const [learnt, setLearnt] = useState(0);
  const prs = useMemo(() => {
    const listed = items.flatMap((i) => i.prs);
    const other = guest && guest.author?.login !== me && guest.state === 'OPEN' ? build([guest]) : [];
    return [...listed, ...other.filter((p) => !listed.some((q) => q.key === p.key))];
  }, [items, guest, me, build]);
  /** Changes with the facts only, so opening a PR does not send them all again. */
  const text = useMemo(() => JSON.stringify(toGuess(prs, [])), [prs]);
  const latest = useRef(prs);
  latest.current = prs;
  /** The versions asked about since the start. A later guess about the same facts would move your list while you work. */
  const known = useRef(new Set<string>());
  const newest = useRef(0);
  useEffect(() => {
    const mine = ++newest.current;
    const asked = toGuess(latest.current, [...looked.current]);
    const named = asked.map((a) => ({ a, key: nameOf(a.pr.owner, a.pr.repo, a.pr.number) }));
    const versions = named.map(({ a, key }) => `${key}@${a.commit}`);
    const prs = asked.map((a, i) => ({ ...a, renew: !known.current.has(versions[i]!) }));
    for (const v of versions) known.current.add(v);
    api.guesses(prs).then((g) => {
      if (mine !== newest.current) return;
      setSealed(Object.fromEntries(named.map(({ key }, i) => [versions[i]!, g.sealed[key]!])));
      setScore(g.score);
    }, say);
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- each decision changes the score and opens a guess
  }, [text, learnt, say]);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** From here on nothing changes the guess about this version. */
  const look = useCallback(
    (p: Pr) => {
      const id = fileKey(p.raw);
      if (!looked.current.has(id)) untold.current.add(id);
      looked.current.add(id);
      clearTimeout(wait.current);
      if (!untold.current.size) return;
      wait.current = setTimeout(() => {
        const opened = latest.current.filter((x) => untold.current.has(fileKey(x.raw)));
        const prs = toGuess(opened, [...untold.current]).map((a) => ({ ...a, renew: false }));
        untold.current.clear();
        // The answer says nothing new: a look never changes a guess.
        if (prs.length) api.guesses(prs).catch(say);
      }, STILL);
    },
    [say],
  );
  /** Your review is on GitHub, so the guess may be opened. */
  const decided = (raw: RawPr, verdict: Verdict) =>
    api.decided(refOf(raw), raw.headRefOid, verdict === 'APPROVE' ? 'approve' : 'comment').then((o) => {
      if (!o) return;
      say(toastWords(o));
      setLearnt((n) => n + 1);
    }, say);
  const sure = useMemo(() => (score?.beats ? sureOf(items, sealed) : undefined), [score, items, sealed]);
  return { of: (raw: RawPr) => sealed[fileKey(raw)], score, sure, look, decided };
}
