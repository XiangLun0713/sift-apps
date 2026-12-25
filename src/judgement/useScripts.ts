import type { Pr } from '../model';
import { repoOf } from '../reading-aids/guard';
import { useSetting } from '../settings';
import { type Found, foundBy, type Script } from './script';

const NONE: Found[] = [];

export type Scripts = ReturnType<typeof useScripts>;
/** Your scripts, on this Mac only. */
export function useScripts() {
  const [all, setAll] = useSetting<Script[]>('scripts', []);
  return {
    all,
    foundIn: (pr: Pr): Found[] => (pr.files ? foundBy(all, repoOf(pr), pr.files) : NONE),
    /** Adds a script, or changes the one with the same id. */
    keep: (s: Script) =>
      setAll((o) => (o.some((x) => x.id === s.id) ? o.map((x) => (x.id === s.id ? s : x)) : [...o, s])),
    remove: (id: string) => setAll((o) => o.filter((s) => s.id !== id)),
  };
}
