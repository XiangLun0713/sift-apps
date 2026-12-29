import { useCallback, useEffect, useRef, useState } from 'react';

/** A press that counts only when it lasts this long. `by` is the key that is down, or empty for the mouse. */
export function useHeld(ms: number, done: () => void, early: (by: string) => void) {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const key = useRef('');
  const latest = useRef({ done, early });
  latest.current = { done, early };
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setOn(false);
  }, []);
  useEffect(() => {
    const up = () => {
      if (timer.current) latest.current.early(key.current);
      stop();
    };
    const other = (e: KeyboardEvent) => {
      if (e.code !== key.current) stop();
    };
    addEventListener('keyup', up);
    addEventListener('pointerup', up);
    addEventListener('keydown', other, true);
    addEventListener('pointercancel', stop);
    addEventListener('blur', stop);
    return () => {
      stop();
      removeEventListener('keyup', up);
      removeEventListener('pointerup', up);
      removeEventListener('keydown', other, true);
      removeEventListener('pointercancel', stop);
      removeEventListener('blur', stop);
    };
  }, [stop]);
  return {
    on,
    start: (by: string) => {
      if (timer.current) return;
      if (!ms) return done();
      key.current = by;
      setOn(true);
      timer.current = setTimeout(() => {
        stop();
        latest.current.done();
      }, ms);
    },
  };
}
