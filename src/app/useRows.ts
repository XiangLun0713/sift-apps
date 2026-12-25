import { useMemo, useState } from 'react';
import { unblocks } from '../day/unblocks';
import type { Focus } from '../focus';
import type { Known, Sort } from '../groups';
import { isStack, OPEN_AT_FIRST, rowIds, sections, type View } from '../List';
import type { Pr } from '../model';
import { useSetting } from '../settings';
import type { QueueState } from './useQueue';

export type Rows = ReturnType<typeof useRows>;
/** The rows of the list as you sorted and folded them, and the one you are on. */
export function useRows({ items, mine, guest, build }: QueueState) {
  const [view, setView] = useState<View>('queue');
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useSetting('open3', OPEN_AT_FIRST);
  const [sorts, setSorts] = useSetting<Record<View, Sort>>('sort', { queue: 'suggested', mine: 'suggested' });
  const [flats, setFlats] = useSetting<Record<View, boolean>>('flat', { queue: false, mine: false });
  const [focus, setFocus] = useState<Focus | 'asking' | null>(null);
  const running = focus && focus !== 'asking' ? focus : null;
  const known = useMemo<Known>(
    () => ({
      unblocks: unblocks(
        items,
        mine.flatMap((i) => i.prs),
      ),
    }),
    [items, mine],
  );
  const shown = useMemo(
    () => sections(view, view === 'mine' ? mine : items, sorts[view], flats[view], known),
    [view, mine, items, sorts, flats, known],
  );
  const ids = useMemo(() => rowIds(shown, open, selected), [shown, open, selected]);
  const stack = items.find((i) => isStack(i) && `stack:${i.id}` === selected);
  const pr = useMemo<Pr | undefined>(() => {
    const listed = [...items, ...mine].flatMap((i) => i.prs).find((p) => p.key === selected);
    return listed ?? (guest && build([guest]).find((p) => p.key === selected));
  }, [items, mine, guest, build, selected]);
  return {
    view,
    setView,
    selected,
    setSelected,
    open,
    setOpen,
    sorts,
    setSorts,
    flats,
    setFlats,
    focus,
    setFocus,
    running,
    known,
    shown,
    ids,
    stack,
    pr,
  };
}
