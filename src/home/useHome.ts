import { useEffect, useMemo, useRef, useState } from 'react';
import type { QueueState } from '../app/useQueue';
import type { Rows } from '../app/useRows';
import { needsYou, sections } from '../List';
import { read } from '../settings';
import { store } from '../spaces/kept';
import { changesOf, firstOf, hasNews } from './looked';

const LOOKED = 'looked';
const lastLook = () => {
  const at = read<unknown>(LOOKED, null);
  return typeof at === 'number' ? at : null;
};

/**
 * When you last looked at the list, which is all that Sift keeps for this. It is the time of the newest answer from
 * GitHub that you had on screen, because what came after it you have not seen.
 */
function useLooked({ ready, status, now }: QueueState) {
  const [since, setSince] = useState(lastLook);
  const seen = ready && status?.synced_at ? status.synced_at * 1000 : null;
  useEffect(() => {
    if (seen && !document.hidden) store(LOOKED, seen);
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the clock asks again once you are back at the window
  }, [seen, now]);
  useEffect(() => {
    const back = () => {
      if (!document.hidden) setSince(lastLook());
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  return since;
}

export type HomeState = ReturnType<typeof useHome>;
/** Home is what shows while no PR is open: the one to start with, and how things stand. */
export function useHome(queue: QueueState, { selected, ids, sorts, flats, known }: Rows) {
  const { items, mine, me, doneNow, ready } = queue;
  const since = useLooked(queue);
  /** You are at Home on purpose, so no PR opens by itself. */
  const [stays, setStays] = useState(false);
  /** What you came from. */
  const [last, setLast] = useState<string | null>(null);
  const news = useMemo(
    () => (since === null || !ready ? null : changesOf(items, mine, me, since)),
    [items, mine, me, since, ready],
  );
  const first = useMemo(
    () => firstOf(sections('queue', items, sorts.queue, flats.queue, known).filter(needsYou), doneNow, last),
    [items, sorts.queue, flats.queue, known, doneNow, last],
  );
  /** Only the start of Sift is greeted. */
  const started = useRef(false);
  return {
    // Not in the moment before the first PR opens by itself, or every panel would go and come back.
    on: ready && !selected && (stays || !ids.length),
    stays,
    setStays,
    setLast,
    first,
    news,
    /** Asked once, when the list is there for the first time: whether there is something to tell before a PR opens. */
    greets: () => {
      if (started.current) return false;
      started.current = true;
      return !items.length || (!!news && hasNews(news));
    },
  };
}
