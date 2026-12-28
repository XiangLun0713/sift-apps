import { useEffect, useState } from 'react';
import { type Running, startChecker } from './ask';
import type { Checked } from './checker';

/** So long after the last letter the code is checked. Half a word is not worth a complaint. */
const REST = 250;
/** What the checker said, and about which text. */
export type Said = Checked & { source: string };

/** The type checker, for as long as the page is open, and what it says about this text. `ask` is null while there is none. */
export function useTyped(source: string, onSaid: (said: Said) => void) {
  const [running, setRunning] = useState<Running | null>(null);
  /** Why there is no checker any more. */
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    const now = startChecker();
    setRunning(now);
    return now.stop;
  }, []);
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => {
      running.ask('check', source).then(
        (said) => said && onSaid({ ...said, source }),
        (e) => setBroken((e as Error).message),
      );
    }, REST);
    return () => clearTimeout(t);
  }, [running, source, onSaid]);
  return { ask: broken ? null : (running?.ask ?? null), broken };
}
