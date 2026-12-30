import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import type { Pane } from '../app/usePane';
import { onceDrawn } from '../app/useScroll';
import { fileKey, type Pr } from '../model';
import type { Stop } from '../reading';

/** Where you are once every place is behind you. */
export const DECIDE = 'decide';
/** In this many milliseconds after a PR opens, what comes in late may still move you to its first question. */
const MOMENT = 1000;
const scrolled = () => !!document.getElementById('diff')?.scrollTop;
export type Step = { id: string; path: string; stop?: Stop };

/**
 * What to go through in a PR: the questions, the places, then the code that Claude has not read. With `goTo`, which only
 * the calm screen with three columns gives, a PR opens at the first of them. Only what is known by then counts, so nothing moves later.
 */
export function useSteps(
  pr: Pr | undefined,
  me: string,
  stops: Stop[],
  { stop, setStop, opened }: Pane,
  /** The stored questions are known. They come first, so a PR that just opened still goes to them. */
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
  /** The PR that is opening, since when, and the place it opened at. */
  const opening = useRef<{ key: string; since: number; at?: string }>(undefined);
  const start = useEffectEvent(() => {
    const opens = pr && `${pr.key} ${opened}`;
    const again = was.current === opens;
    was.current = opens;
    // The author pushed, so what you were done with is not what is here now.
    if (again) return stop === DECIDE ? setStop('') : undefined;
    opening.current = pr && { key: pr.key, since: Date.now() };
  });
  const open = useEffectEvent(() => {
    const now = opening.current;
    if (!now || now.key !== pr?.key) return;
    if (ready) opening.current = undefined;
    const first = steps[0]?.id;
    // You can have gone on by yourself in the meantime, or be reading here already.
    const gone = now.at ? stop !== now.at || Date.now() - now.since > MOMENT : stop || scrolled();
    if (!goTo || !first || first === now.at || gone) return;
    now.at = first;
    setStop(first);
    onceDrawn(() => goTo(first));
  });
  const version = pr ? fileKey(pr.raw) : '';
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each version of a PR, and each time you open it
  useEffect(() => start(), [version, opened]);
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the same, as soon as its files and its questions are there
  useEffect(() => open(), [version, opened, ready]);
  return steps;
}
