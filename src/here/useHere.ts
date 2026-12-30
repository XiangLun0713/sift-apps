import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { closest, type LineAt, lineOf, pathOf, rowAt, textOf } from '../reading-aids/rows';

/** Away for this long, you no longer know where you were. */
const AWAY = 20 * 60_000;
/** Without a press for this long, the line you are on is the one to remember. */
const SETTLED = 60_000;

type Spot = { pr: string; commit: string; line: LineAt; text: string };

/** The row of the line you left. After a push it is the one with the same words, or none. */
function rowOf(pr: Pr, { commit, line, text }: Spot) {
  if (pr.raw.headRefOid === commit) return rowAt(pr, line, true);
  const row = closest(pr, line, text);
  return row && text && textOf(row, line.side) === text ? row : null;
}

/**
 * Remembers the line you are on once you stop pressing anything, and marks it when you were away. The mark is there before
 * you are back, so nothing moves in front of you, and the first press takes it away.
 */
export function useHere(sift: Sift) {
  const { pr } = sift.rows;
  const [mark, setMark] = useState<Spot | null>(null);
  const look = (): Spot | null => {
    const row = sift.trail.row();
    const line = row && pr && lineOf(row, pathOf(row, pr));
    return row && line ? { pr: pr.key, commit: pr.raw.headRefOid, line, text: textOf(row, line.side) } : null;
  };
  const latest = useRef(look);
  latest.current = look;

  useEffect(() => {
    let last = Date.now();
    let spot: Spot | null = null;
    let marked = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wake = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(check, ms);
    };
    function check() {
      const idle = Date.now() - last;
      if (marked) return;
      if (idle < SETTLED) return wake(SETTLED - idle);
      spot ??= latest.current();
      if (idle < AWAY) return wake(AWAY - idle);
      marked = true;
      setMark(spot);
    }
    const press = () => {
      last = Date.now();
      spot = null;
      if (marked) setMark(null);
      if (marked || !timer) wake(SETTLED);
      marked = false;
    };
    /** A Mac that slept did not count the time, so the first sign of you does. */
    const back = () => {
      if (document.hidden) return;
      if (Date.now() - last >= AWAY) return check();
      last = Date.now();
    };
    const on = { capture: true, passive: true };
    const presses = ['keydown', 'pointerdown', 'wheel'] as const;
    for (const e of presses) window.addEventListener(e, press, on);
    window.addEventListener('pointermove', back, on);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    wake(SETTLED);
    return () => {
      clearTimeout(timer);
      for (const e of presses) window.removeEventListener(e, press, on);
      window.removeEventListener('pointermove', back, on);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);

  // After every drawing, because a check with GitHub while you are away can draw the row again.
  useLayoutEffect(() => {
    if (!mark || !pr?.files || pr.key !== mark.pr) return;
    const row = rowOf(pr, mark);
    if (!row) return;
    row.dataset.here = pr.raw.headRefOid === mark.commit ? 'You were here' : 'You were here. The author pushed since.';
    return () => void delete row.dataset.here;
  });
}
