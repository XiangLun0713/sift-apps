import { useEffect, useMemo, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { Rows } from '../app/useRows';
import { read, useSetting } from '../settings';
import { repoIn } from '../shell/lists';
import { isPage } from '../shell/slots';
import {
  fromOld,
  isChanged,
  isLayout,
  type Kept,
  type Layout,
  layoutOf,
  type Place,
  PRESETS,
  toKept,
  toLine,
} from './layouts';
import {
  bring,
  type Draw,
  forget,
  hasOwn,
  isInside,
  keptAs,
  layoutFor,
  leave,
  type Left,
  type Memory,
  sameLine,
  seenFrom,
  type Stand,
  standIn,
  standsAt,
  startWith,
  toMemory,
  withoutPlace,
} from './memory';

const old = () =>
  fromOld({ layout: read('layout', 'today'), under: read('under', null), widths: read<unknown>('widths', null) });

/** What the layout on screen depends on. */
type Now = {
  kept: Kept;
  memory: Memory;
  /** The repository of the PR or the stack that is selected. */
  repo: string | null;
  inside: boolean;
  /** The repository whose layout is on screen. Null for the usual one. */
  who: string | null;
  /** The panels that Sift brought to the front in the layout of a repository. That is no wish of yours, so it is not kept. */
  brought: { who: string; ids: string[] } | null;
};
/** The layout as you left it, and as it stands with what Sift brought to the front. */
const standing = ({ kept, memory, who, brought }: Pick<Now, 'kept' | 'memory' | 'who' | 'brought'>, draw: Draw) => {
  const base = layoutFor(kept, memory, who);
  return { base, mine: brought?.who === who ? brought.ids.reduce((l, id) => bring(l, id, draw), base) : base };
};

/**
 * The layouts you keep: your usual one, and how you left each repository. A repository gets its own back once you are in
 * one of its PRs. `draw` gives a layout as this window shows it.
 */
export function useKept({ selected, pr, stack, running }: Rows, { suggest }: Notices, draw: Draw) {
  const [raw, save] = useSetting<unknown>('panels', null);
  const kept = useMemo<Kept>(() => toKept(raw) ?? old(), [raw]);
  const [rawMemory, saveMemory] = useSetting<unknown>('repo-layouts', null);
  const memory = useMemo(() => toMemory(rawMemory), [rawMemory]);
  const [entered, setEntered] = useState<string | null>(null);
  const [brought, setBrought] = useState<Now['brought']>(null);
  const page = isPage(selected);
  // Another PR starts outside again. A page of the settings only stands in front of the PR.
  if (entered && entered !== selected && !page) setEntered(null);
  const repo = repoIn({ pr, stack });
  const inside = !!repo && isInside({ selected, entered, running });
  const who = !memory.on ? null : inside ? repo : memory.at;
  const base = useMemo(() => layoutFor(kept, memory, who), [kept, memory, who]);
  const { mine } = standing({ kept, memory, who, brought }, draw);
  const seen = seenFrom(kept, memory, who);

  // One press can do several things, each before the next drawing. So all of them start from here.
  const latest = useRef<Now>(null!);
  latest.current = { kept, memory, repo, inside, who, brought };
  const change = (next: Partial<Now>) => {
    const was = latest.current;
    latest.current = { ...was, ...next };
    if (next.kept && next.kept !== was.kept) save(next.kept);
    if (next.memory && next.memory !== was.memory) saveMemory(next.memory);
    if (next.brought !== undefined) setBrought(next.brought);
  };
  /** The layout that was on screen before this one. */
  const last = useRef({ who, base, at: seen.at });
  /** You are in this PR now. True when that puts another layout on screen. */
  const goIn = () => {
    const { repo: to, memory: m, who: from } = latest.current;
    if (!to || page) return false;
    setEntered(selected);
    if (!m.on) return false;
    change({ inside: true, who: to, memory: m.at === to ? m : { ...m, at: to } });
    if (from === to) return false;
    change({ brought: null });
    return true;
  };
  const goInLatest = useRef(goIn);
  goInLatest.current = goIn;

  /** Keeps a layout for the repository on screen, or as your usual one. */
  const keep = (at: string, l: Layout, rest: Partial<Kept> = {}) => {
    const { kept: k, memory: m, who: to, inside: here } = latest.current;
    const all = { ...k, ...rest };
    if (!to || !(here || hasOwn(k, m, to))) return change({ kept: keptAs(all, at, l) });
    const own = { ...m.left[to]?.own, [at]: toLine(l) };
    change({ kept: Object.keys(rest).length ? all : k, memory: leave(m, to, { at, own }) });
  };
  /** Something you moved. What is about the list counts for every repository. */
  const edit = (by: (l: Layout) => Layout, shared = false, names?: Record<string, string>) => {
    const { kept: k, memory: m, who: to } = latest.current;
    const from = standing(latest.current, draw).base;
    const next = by(from);
    if (next === from) return;
    const own = hasOwn(k, m, to);
    const rest = names ? { names: { ...k.names, ...names } } : {};
    if (!shared) return keep(seenFrom(k, m, to).at, next, rest);
    change({ kept: keptAs({ ...k, ...rest }, k.at, by(layoutOf(k))) });
    if (own) keep(seenFrom(k, m, to).at, next);
  };
  /** Something you did with one panel. You are in the PR then, and what you see is what you go on from. */
  const editPanel = (id: string, by: (l: Layout) => Layout, shared = false, names?: Record<string, string>) => {
    const { inside: here, kept: k, memory: m, who: from } = latest.current;
    if (id !== 'list' && !here) {
      const [at, l] = [seenFrom(k, m, from).at, standing(latest.current, draw).base];
      if (goIn() && !sameLine(l, standing(latest.current, draw).base)) keep(at, l);
      last.current = { ...last.current, who: latest.current.who };
    }
    edit(by, shared || id === 'list', names);
  };
  /** Puts a whole layout on screen: for the repository you are in, or else as your usual one. */
  const choose = (at: string, l: Layout, all: Partial<Kept> = {}) => {
    const { inside: here, memory: m } = latest.current;
    // From outside a PR it is your usual one, so that is what you see next.
    if (!here && m.at) change({ who: null, memory: { ...m, at: null } });
    change({ brought: null });
    keep(at, l, all);
  };
  /** Opens what a panel needs to be seen. For a repository only for now, because Sift does it and not you. */
  const open = (id: string) => {
    const { kept: k, memory: m, who: to, brought: b } = latest.current;
    const l = standing(latest.current, draw).mine;
    const next = bring(l, id, draw);
    if (next === l) return;
    if (hasOwn(k, m, to)) change({ brought: { who: to, ids: [...(b?.who === to ? b.ids : []), id] } });
    else change({ kept: keptAs(k, k.at, next) });
  };
  /** What Sift opened no longer counts once you fold it or hide it. */
  const letGo = (what: { place: Place } | { id: string }) => {
    const b = latest.current.brought;
    if (!b) return;
    const l = standing(latest.current, draw).mine;
    const ids = 'id' in what ? b.ids.filter((x) => x !== what.id) : withoutPlace(l, b.ids, what.place, draw);
    change({ brought: { ...b, ids } });
  };
  // Focus mode goes from PR to PR by itself, so nothing is pressed.
  useEffect(() => {
    if (inside) goInLatest.current();
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another repository, or the switch, asks for it again
  }, [inside, repo, memory.on]);
  /** Has the layout from before the last change of repository stay, for this one. */
  const stayWith = (to: string, how: Left) => {
    const m = latest.current.memory;
    change({ memory: leave(m, to, { at: how.at, own: { ...m.left[to]?.own, ...how.own } }), brought: null });
  };
  const stayLatest = useRef(stayWith);
  stayLatest.current = stayWith;
  useEffect(() => {
    const was = last.current;
    last.current = { who, base, at: seen.at };
    if (!who || !inside || was.who === who || sameLine(was.base, base)) return;
    const words = Object.hasOwn(memory.left, who)
      ? `The layout you left in ${who}`
      : hasOwn(kept, memory, who)
        ? `The first layout for ${who}`
        : `Your usual layout, in ${who}`;
    suggest(words, {
      name: 'Keep this one instead',
      run: () => stayLatest.current(who, { at: was.at, own: { [was.at]: toLine(was.base) } }),
    });
  }, [who, inside, base, seen.at, memory, kept, suggest]);
  return {
    kept,
    seen,
    base,
    mine,
    /** The same, also in the middle of a press that has already changed something. */
    mineNow: () => standing(latest.current, draw).mine,
    inside,
    who,
    goIn: () => goInLatest.current(),
    change: (next: Kept) => change({ kept: next }),
    edit,
    editPanel,
    choose,
    /** The layout you are in as Sift brings it. */
    putBack: (l: Layout) => {
      change({ brought: null });
      keep(seen.at, l);
    },
    open,
    letGo,
    standsIn: (id: string, repo: string | null) => standsAt(layoutFor(kept, memory, memory.on ? repo : null), id),
    stand: (id: string, to: Stand, repo: string | null, not: string[] = []) => {
      const { kept: k, memory: m } = latest.current;
      change({ ...standIn(k, m, id, to, m.on ? repo : null, not), brought: null });
    },
    /** What the sheet of layouts says and changes about the repositories. */
    byRepo: {
      /** Whether each repository keeps the layout you left in it. */
      remembers: memory.on,
      setRemembers: (on: boolean) => change({ memory: { ...latest.current.memory, on, at: null }, brought: null }),
      /** How you left each repository, the last one first. */
      left: () =>
        Object.keys(memory.left)
          .toReversed()
          .map((name) => {
            const { at, saved: all } = seenFrom(kept, memory, name);
            const title = isLayout(at) ? PRESETS[at].name : all.find((s) => s.id === at)!.name;
            return { repo: name, title, changed: isLayout(at) && isChanged(at, layoutFor(kept, memory, name)) };
          }),
      forget: (name: string) => change({ memory: forget(latest.current.memory, name), brought: null }),
      forgetAll: () => change({ memory: { ...latest.current.memory, left: {} }, brought: null }),
      /** The layout a first visit starts with, by `owner/name` or by owner. */
      first: memory.first,
      startWith: (name: string, id: string) => change({ memory: startWith(latest.current.memory, name, id) }),
    },
  };
}
