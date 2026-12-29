import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import type { Pane } from '../app/usePane';
import { onceDrawn } from '../app/useScroll';
import { fileKey, type Pr } from '../model';
import type { Stop } from '../reading';

/** Where you are once every place is behind you. */
export const DECIDE = 'decide';
export type Step = { id: string; path: string; stop?: Stop };

/**
 * What to go through in a PR: the questions, the places, then the code that Claude has not read. With `goTo`, which only
 * the calm screen with three columns gives, a PR opens at the first of them. Only what is known by then counts, so nothing moves later.
 */
export function useSteps(
  pr: Pr | undefined,
  me: string,
  stops: Stop[],
  { stop, setStop }: Pane,
  /** The stored questions are known. They come first, so opening waits the moment it takes to look them up. */
  looked: boolean,
  goTo: ((id: string) => void) | null,
) {
  const steps = useMemo((): Step[] => {
    if (!pr || pr.author === me) return [];
    const missing = new Set(pr.reading?.unread.filter((u) => u.code).map((u) => u.path));
    return [
      ...stops.map((s) => ({ id: s.id, path: s.path, stop: s })),
      ...(pr.files ?? []).flatMap((f, n) => (missing.has(f.path) ? [{ id: `unread${n}`, path: f.path }] : [])),
    ];
  }, [pr, me, stops]);
  const ready = looked && !!pr?.files;
  const was = useRef<string>(undefined);
  /** The PR that has yet to open at its first place. */
  const opening = useRef<string>(undefined);
  const start = useEffectEvent(() => {
    const again = was.current === pr?.key;
    was.current = pr?.key;
    // The author pushed, so what you were done with is not what is here now.
    if (again) return stop === DECIDE ? setStop('') : undefined;
    opening.current = pr?.key;
  });
  const open = useEffectEvent(() => {
    if (!ready || opening.current !== pr?.key) return;
    opening.current = undefined;
    const first = steps[0];
    // You can have gone on by yourself in the meantime.
    if (!goTo || !first || stop || document.getElementById('diff')?.scrollTop) return;
    setStop(first.id);
    onceDrawn(() => goTo(first.id));
  });
  const version = pr ? fileKey(pr.raw) : '';
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each version of a PR
  useEffect(() => start(), [version]);
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the same, as soon as its files and its questions are there
  useEffect(() => open(), [version, ready]);
  return steps;
}
