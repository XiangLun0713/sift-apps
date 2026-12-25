import { useMemo, useState } from 'react';
import { unblocks } from '../day/unblocks';
import { type Focus, fill, within } from '../focus';
import { type Known, type Sort, sortsOf } from '../groups';
import type { Guess } from '../judgement/useGuess';
import { isStack, needsYou, OPEN_AT_FIRST, rowIds, sections, type View } from '../List';
import type { Pr } from '../model';
import { useSetting } from '../settings';
import type { QueueState } from './useQueue';

export type Rows = ReturnType<typeof useRows>;
/** The rows of the list as you sorted and folded them, and the one you are on. */
export function useRows({ items, mine, guest, build, doneNow }: QueueState, { sure }: Guess) {
  const [view, setView] = useState<View>('queue');
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useSetting('open2', OPEN_AT_FIRST);
  const [saved, setSorts] = useSetting<Record<View, Sort>>('sort', { queue: 'suggested', mine: 'suggested' });
  const [flats, setFlats] = useSetting<Record<View, boolean>>('flat', { queue: false, mine: false });
  const [focus, setFocus] = useState<Focus | 'asking' | null>(null);
  const running = focus && focus !== 'asking' ? focus : null;
  const known = useMemo<Known>(
    () => ({
      unblocks: unblocks(
        items,
        mine.flatMap((i) => i.prs),
      ),
      sure,
    }),
    [items, mine, sure],
  );
  const sortFor = (v: View) => (sortsOf(v, known).some(([s]) => s === saved[v]) ? saved[v] : 'suggested');
  const sorts: Record<View, Sort> = { queue: sortFor('queue'), mine: sortFor('mine') };
  const sort = sorts[view];
  /** The PRs that fill the time you have. They stay the same while you work, so that the set comes to an end. */
  const [fitted, setFitted] = useState<{ time: number; set: string[] } | null>(null);
  const fit = (time: number | null, by = sorts.queue) => {
    if (!time) return setFitted(null);
    const order = sections('queue', items, by, flats.queue, known).filter(needsYou);
    const set = fill(
      order.flatMap((s) => s.items),
      time,
      doneNow,
    );
    setFitted({ time, set });
    setSelected((s) => (s && set.includes(s) ? s : null));
  };
  const sortBy = (by: Sort) => {
    setSorts((o) => ({ ...o, [view]: by }));
    if (view === 'queue' && fitted) fit(fitted.time, by);
  };
  const queued = useMemo(() => (fitted ? within(items, fitted.set) : items), [items, fitted]);
  const shown = useMemo(
    () => sections(view, view === 'mine' ? mine : queued, sort, flats[view], known),
    [view, mine, queued, sort, flats, known],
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
    sortBy,
    fitted,
    fit,
    queued,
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
