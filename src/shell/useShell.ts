import { useRef } from 'react';
import { useSetting } from '../settings';

const flip = (all: string[], id: string) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]);

export type Shell = ReturnType<typeof useShell>;
/** What is folded, and what stands under the code. The same for every PR, and kept for the next start. */
export function useShell() {
  const [opened, setOpened] = useSetting<string[]>('sections', []);
  const [shut, setShut] = useSetting<string[]>('shut', []);
  /** The section under the code, if the PR you are on has it. */
  const [under, setUnder] = useSetting<string | null>('under', null);
  /** Everything ↑ and ↓ go through now, in the order of the list. */
  const walk = useRef<string[]>([]);
  return {
    opened,
    foldSection: (id: string) => setOpened((o) => flip(o, id)),
    openSection: (id: string) => setOpened((o) => [...new Set([...o, id])]),
    shut,
    foldGroup: (id: string) => setShut((o) => flip(o, id)),
    under,
    setUnder,
    walk,
  };
}
