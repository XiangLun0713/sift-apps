import { useCallback, useRef, useState } from 'react';
import { SECTION_TOOLS, type ToolId } from '../home/tools';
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
  /** The tools without a pin that you went to. They show until you go to another PR. */
  const [asked, setAsked] = useState<ToolId[]>([]);
  const ask = (id: ToolId) => setAsked((o) => (o.includes(id) ? o : [...o, id]));
  /** What you are dragging, and where it would land. */
  const [over, setOver] = useState<{ id: string; at: Drop | null } | null>(null);
  /** Everything ↑ and ↓ go through now, in the order of the list. */
  const walk = useRef<string[]>([]);
  return {
    opened,
    foldSection: (id: string) => setOpened((o) => flip(o, id)),
    openSection: (id: string) => {
      const tool = SECTION_TOOLS[id];
      if (tool) ask(tool);
      setOpened((o) => [...new Set([...o, id])]);
    },
    asked,
    ask,
    /** Another PR, so what you asked for on this one is over. */
    forget: useCallback(() => setAsked((o) => (o.length ? [] : o)), []),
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
