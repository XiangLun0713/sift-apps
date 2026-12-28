import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { Ask } from './ask';
import type { Tip } from './checker';
import type { State } from './history';
import { letterAt } from './place';

/** The pointer rests this long before a type shows, and the cursor before its line below is written again. */
const REST = 200;

/** The type under the pointer, and the one at the cursor for those who use no pointer. */
export function useTips(ask: Ask | null, now: RefObject<State>, layer: RefObject<HTMLElement | null>) {
  const [under, setUnder] = useState<Tip | null>(null);
  const [cursor, setCursor] = useState<Tip | null>(null);
  const timers = useRef<{ under?: ReturnType<typeof setTimeout>; cursor?: ReturnType<typeof setTimeout> }>({});
  useEffect(() => {
    const { current: all } = timers;
    return () => {
      clearTimeout(all.under);
      clearTimeout(all.cursor);
    };
  }, []);
  const hide = useCallback(() => {
    clearTimeout(timers.current.under);
    setUnder(null);
  }, []);
  /** Asks about a place, and drops the answer when the text or the place is another one by then. */
  const tell = async (at: number, still: () => boolean, set: (tip: Tip | null) => void) => {
    const { text } = now.current;
    const said = await ask?.('tip', text, at).catch(() => null);
    if (now.current.text === text && still()) set(said ?? null);
  };
  const point = (x: number, y: number) => {
    clearTimeout(timers.current.under);
    const mine = setTimeout(() => {
      const at = layer.current && letterAt(layer.current, now.current.text, x, y);
      if (at === null) return setUnder(null);
      void tell(at, () => timers.current.under === mine, setUnder);
    }, REST);
    timers.current.under = mine;
  };
  const moved = () => {
    clearTimeout(timers.current.cursor);
    const mine = setTimeout(() => {
      void tell(now.current.from, () => timers.current.cursor === mine, setCursor);
    }, REST);
    timers.current.cursor = mine;
  };
  return { under, cursor, point, moved, hide };
}
