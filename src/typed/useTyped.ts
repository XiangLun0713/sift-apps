import { useEffect, useState } from 'react';
import { type Running, startChecker } from './ask';
import type { Checked } from './checker';

/** So long after the last letter the code is checked. Half a word is not worth a complaint. */
const REST = 250;
/** What the checker said, and about which text. */
export type Said = Checked & { source: string };

export type Typed = ReturnType<typeof useTyped>;
/** The type checker, for as long as the page is open. `ask` is null while there is none. */
export function useTyped() {
  const [running, setRunning] = useState<Running | null>(null);
  /** Why there is no checker any more. */
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    const now = startChecker();
    setRunning(now);
    return now.stop;
  }, []);
  return { ask: broken ? null : (running?.ask ?? null), broken, setBroken };
}

/** Asks what is wrong in this text, each time it rests. */
export function useCheck({ ask, setBroken }: Typed, source: string, onSaid: (said: Said) => void) {
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => {
      ask('check', source).then(
        (said) => said && onSaid({ ...said, source }),
        (e) => setBroken((e as Error).message),
      );
    }, REST);
    return () => clearTimeout(t);
  }, [ask, setBroken, source, onSaid]);
}
