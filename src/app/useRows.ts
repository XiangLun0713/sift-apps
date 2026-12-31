import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { firstLooks, TOO_LONG } from '../day/firstLook';
import { unblocks } from '../day/unblocks';
import { fill, type Focus, within } from '../focus';
import { type Item, type Known, type Sort, sortsOf } from '../groups';
import type { Guess } from '../judgement/useGuess';
import { isStack, needsYou, OPEN_AT_FIRST, rowIds, type Section, sections, type View } from '../List';
import { changesKey, type Pr } from '../model';
import { useSetting } from '../settings';
import { isPage } from '../shell/slots';
import type { QueueState } from './useQueue';

const isIn = (i: Item, id: string | null) => id === `stack:${i.id}` || i.prs.some((p) => p.key === id);
const holds = (s: Section, id: string | null) => s.items.some((i) => isIn(i, id));
const NONE: Record<View, string | null> = { queue: null, mine: null };
export type Rows = ReturnType<typeof useRows>;
/** The rows of the list as you sorted and folded them, and the one you are on. */
export function useRows({ items, mine, guest, build, doneNow, now, goFirst }: QueueState, { sure }: Guess) {
  const [view, setView] = useState<View>('queue');
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useSetting('open3', OPEN_AT_FIRST);
  const [saved, setSorts] = useSetting<Record<View, Sort>>('sort', { queue: 'suggested', mine: 'suggested' });
  const [flats, setFlats] = useSetting<Record<View, boolean>>('flat', { queue: false, mine: false });
  const [focus, setFocus] = useState<Focus | 'asking' | null>(null);
  const running = focus && focus !== 'asking' ? focus : null;
  /** By the hour, or the list would be sorted again each minute. */
  const hour = Math.floor(now / 36e5);
  const known = useMemo<Known>(
    () => ({
      unblocks: unblocks(
        items,
        mine.flatMap((i) => i.prs),
      ),
      sure,
      unseen: firstLooks(items, hour * 36e5),
      overdue: firstLooks(items, hour * 36e5, TOO_LONG),
    }),
    [items, mine, sure, hour],
  );
  /** The one group you asked for in each view. Not kept after a restart, so that nothing is out of sight the next day. */
  const [onlys, setOnlys] = useState<Record<View, string | null>>(NONE);
  const sortFor = (v: View) => (sortsOf(v, known).some(([s]) => s === saved[v]) ? saved[v] : 'suggested');
  const sorts: Record<View, Sort> = { queue: sortFor('queue'), mine: sortFor('mine') };
  const sort = sorts[view];
  /** The PRs that fill the time you have. They stay the same while you work, so that the set comes to an end. */
  const [fitted, setFitted] = useState<{ time: number; set: string[] } | null>(null);
  const fit = (time: number | null, by = sorts.queue) => {
    // Before the list is here, what fits would be nothing, and stay so.
    if (!time || !items.length) return setFitted(null);
    setOnlys((o) => ({ ...o, queue: null }));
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
  const every = useMemo(
    () => sections(view, view === 'mine' ? mine : queued, sort, flats[view], known),
    [view, mine, queued, sort, flats, known],
  );
  /** Every group with all of its PRs, also while the list shows none, or only what fits your time. */
  const groups = useMemo(
    () =>
      (flats[view] || (view === 'queue' && fitted)
        ? sections(view, view === 'mine' ? mine : items, sort, false, known)
        : every
      ).filter((s) => s.name),
    [every, view, mine, items, fitted, sort, flats, known],
  );
  const wanted = onlys[view];
  const only = groups.some((s) => s.id === wanted) ? wanted : null;
  useEffect(() => {
    // Its last PR has gone. Were it kept, the list would shrink again by itself once another one comes.
    if (wanted && !only) setOnlys((o) => ({ ...o, [view]: null }));
  }, [wanted, only, view]);
  const shown = useMemo(
    // The title over the list has its name, so it needs no heading.
    () => (only ? groups.filter((s) => s.id === only).map((s) => ({ ...s, name: null })) : every),
    [only, groups, every],
  );
  /** Only this group, or all of them. Like the time you have, it opens the first one unless yours is among them. */
  const choose = (id: string | null) => {
    if (view === 'queue') setFitted(null);
    setOnlys((o) => ({ ...o, [view]: id }));
    const here = groups.find((s) => s.id === id);
    if (here && !holds(here, selected)) setSelected(null);
  };
  const latest = useRef({ shown, queue: items, mine });
  latest.current = { shown, queue: items, mine };
  /** What you go to is always in its list, so a group without it gives way. */
  const reveal = useCallback((id: string) => {
    const { shown, ...lists } = latest.current;
    if (isPage(id) || shown.some((s) => holds(s, id))) return;
    // A link can lead to the list that is not in sight.
    const other = (['queue', 'mine'] as const).find((v) => lists[v].some((i) => isIn(i, id)));
    setOnlys((o) => (other ? (o[other] ? { ...o, [other]: null } : o) : NONE));
  }, []);
  const ids = useMemo(() => rowIds(shown, open, selected), [shown, open, selected]);
  const stack = items.find((i) => isStack(i) && `stack:${i.id}` === selected);
  const pr = useMemo<Pr | undefined>(() => {
    const listed = [...items, ...mine].flatMap((i) => i.prs).find((p) => p.key === selected);
    return listed ?? (guest && build([guest]).find((p) => p.key === selected));
  }, [items, mine, guest, build, selected]);
  const version = pr && changesKey(pr.raw);
  useEffect(() => {
    if (version) goFirst(version);
  }, [version, goFirst]);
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
    every,
    groups,
    only,
    choose,
    reveal,
    shown,
    ids,
    stack,
    pr,
  };
}
