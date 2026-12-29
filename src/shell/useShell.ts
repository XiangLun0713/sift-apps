import { useCallback, useRef, useState } from 'react';
import { COMMENTS } from '../panels/places';
import type { Drop } from '../panels/useDrag';
import { useSetting } from '../settings';
import { useParts } from './useParts';

const flip = (all: string[], id: string) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]);

export type Shell = ReturnType<typeof useShell>;
/** What is folded, and the order of the sections. The same for every PR, and kept for the next start. */
export function useShell() {
  const [opened, setOpened] = useSetting<string[]>('sections', [COMMENTS]);
  const [shut, setShut] = useSetting<string[]>('shut', []);
  const parts = useParts();
  /** Whether all facts of this PR are open, on the calm screen. */
  const [facts, setFacts] = useState(false);
  /** What you are dragging, and where it would land. */
  const [over, setOver] = useState<{ id: string; at: Drop | null } | null>(null);
  /** Everything ↑ and ↓ go through now, in the order of the list. */
  const walk = useRef<string[]>([]);
  return {
    opened,
    foldSection: (id: string) => setOpened((o) => flip(o, id)),
    openSection: (id: string) => {
      setFacts(true);
      setOpened((o) => [...new Set([...o, id])]);
    },
    facts,
    setFacts,
    /** Another PR starts with its facts closed. */
    forget: useCallback(() => setFacts(false), []),
    shut,
    foldGroup: (id: string) => setShut((o) => flip(o, id)),
    parts,
    order: parts.order,
    setOrder: parts.setOrder,
    over,
    setOver,
    walk,
  };
}
