import { useCallback, useState } from 'react';
import { keyOf, type RawPr } from '../model';
import { type Draft, written } from '../talk';
import type { Said } from './ending';

export type Ending = ReturnType<typeof useEnding>;
/** What you said since Sift started, for the page after the last PR. It is kept nowhere. */
export function useEnding() {
  const [said, setSaid] = useState<Said[]>([]);
  const takeBack = useCallback((key: string) => setSaid((o) => o.filter((s) => s.key !== key)), []);
  const add = useCallback((raw: RawPr, d: Draft) => {
    const one = { key: keyOf(raw), raw, verdict: d.verdict, comments: written(d).length, at: Date.now() };
    setSaid((o) => [...o.filter((s) => s.key !== one.key), one]);
  }, []);
  return { said, add, takeBack };
}
