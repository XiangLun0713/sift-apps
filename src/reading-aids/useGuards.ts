import { useMemo } from 'react';
import type { ChangedFile, Pr } from '../model';
import { useSetting } from '../settings';
import { type Guard, type Hit, hitsOf, repoOf } from './guard';

const NONE: Hit[] = [];

export type Guards = ReturnType<typeof useGuards>;
/** The lines you guard, on this Mac only, and the PRs that change one. */
export function useGuards() {
  const [all, setAll] = useSetting<Guard[]>('guards', []);
  /** Worked out once for each diff, because the whole list asks. */
  const hits = useMemo(() => {
    const known = new WeakMap<ChangedFile[], Hit[]>();
    return (pr: Pr): Hit[] => {
      if (!pr.files || !all.length) return NONE;
      const found = known.get(pr.files) ?? hitsOf(all, repoOf(pr), pr.files);
      known.set(pr.files, found);
      return found;
    };
  }, [all]);
  return {
    all,
    hits,
    add: (g: Guard) => setAll((o) => [...o, g]),
    remove: (id: string) => setAll((o) => o.filter((g) => g.id !== id)),
  };
}
