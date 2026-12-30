import { useMemo } from 'react';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { unaskedIn } from './unasked';

/** What nobody asked about in a PR you review. Null while there is nothing to hold it against: no question and no place yet. */
export function useUnasked({ questions: { stops }, reading: { since } }: Sift, pr: Pr | undefined) {
  const files = pr?.files;
  return useMemo(() => {
    if (!files || !stops.length) return null;
    const found = unaskedIn(files, stops, since);
    return found.lines ? found : null;
  }, [files, stops, since]);
}
