import { useRef, useState } from 'react';
import { COMMENTS } from '../panels/places';
import { useSetting } from '../settings';

const flip = (all: string[], id: string) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]);

export type Shell = ReturnType<typeof useShell>;
/** What is folded, and what stands under the code. The same for every PR, and kept for the next start. */
export function useShell() {
  const [opened, setOpened] = useSetting<string[]>('sections', [COMMENTS]);
  const [shut, setShut] = useSetting<string[]>('shut', []);
  /** The sections in the order you gave them. Empty until you move one. */
  const [order, setOrder] = useSetting<string[]>('order', []);
  /** Where the section you are dragging would land: the id of another one, or `code`. */
  const [over, setOver] = useState<{ to: string; below: boolean } | null>(null);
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
    order,
    setOrder,
    over,
    setOver,
    under,
    setUnder,
    walk,
  };
}
