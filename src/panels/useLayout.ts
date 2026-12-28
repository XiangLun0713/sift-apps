import { useEffect, useMemo, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { Rows } from '../app/useRows';
import { read, useSetting } from '../settings';
import { isPage } from '../shell/slots';
import type { Shell } from '../shell/useShell';
import {
  cleanName,
  CORE,
  extrasOf,
  fold,
  fromLine,
  fromOld,
  hide,
  isChanged,
  isCore,
  isLayout,
  type Kept,
  type Layout,
  layoutOf,
  move,
  type Place,
  placeOf,
  preset,
  PRESETS,
  type Saved,
  type Shared,
  type Size,
  step,
  toBrief,
  toKept,
  toLine,
  type Way,
} from './layouts';
import {
  bring,
  forget,
  hasOwn,
  isInside,
  layoutFor,
  leave,
  type Left,
  type Memory,
  sameLine,
  seenFrom,
  startWith,
  toMemory,
  withoutPlace,
} from './memory';
import { LOG, PLUGIN, SECTIONS } from './places';

const NAMES = new Map(Object.entries({ ...CORE, ...SECTIONS }));
const isOn = (plugin: string) => {
  const on = read<unknown>('plugins', []);
  return Array.isArray(on) && on.includes(plugin);
};
/** Whether this Sift can fill a panel: it is one of its own, or a plugin that you turned on. */
export const hasPanel = (id: string) => NAMES.has(id) || (id.startsWith(PLUGIN) && isOn(id.slice(PLUGIN.length)));
const newId = () => `own-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;

const old = () =>
  fromOld({ layout: read('layout', 'today'), under: read('under', null), widths: read<unknown>('widths', null) });

/** The layout with this id as it stands now, and you in it. */
const keptAs = (kept: Kept, at: string, l: Layout): Kept =>
  isLayout(at)
    ? { ...kept, at, own: { ...kept.own, [at]: toLine(l) } }
    : { ...kept, at, saved: kept.saved.map((s) => (s.id === at ? { ...s, line: toLine(l) } : s)) };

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
const standing = ({ kept, memory, who, brought }: Pick<Now, 'kept' | 'memory' | 'who' | 'brought'>) => {
  const base = layoutFor(kept, memory, who);
  return { base, mine: brought?.who === who ? brought.ids.reduce(bring, base) : base };
};
const repoIn = (key: string | undefined) => key?.slice(0, key.indexOf('#')) ?? null;

export type LayoutState = ReturnType<typeof useLayout>;
/**
 * Which panel stands where. Only you change it: a repository gets back what you left there, and only once you are in one
 * of its PRs.
 */
export function useLayout({ selected, pr, stack, running }: Rows, { openSection }: Shell, { suggest }: Notices) {
  const [raw, save] = useSetting<unknown>('panels', null);
  const kept = useMemo<Kept>(() => toKept(raw) ?? old(), [raw]);
  const [rawMemory, saveMemory] = useSetting<unknown>('repo-layouts', null);
  const memory = useMemo(() => toMemory(rawMemory), [rawMemory]);
  const [entered, setEntered] = useState<string | null>(null);
  const [brought, setBrought] = useState<Now['brought']>(null);
  /** The panel in front where the middle shows one at a time. */
  const [tab, setTab] = useState('brief');
  // The settings pages have no other shape than three columns.
  const page = isPage(selected);
  // Another PR starts outside again. A page of the settings only stands in front of the PR.
  if (entered && entered !== selected && !page) setEntered(null);
  const repo = repoIn(pr?.key ?? stack?.prs[0]?.key);
  const inside = !!repo && isInside({ selected, entered, running });
  const who = !memory.on ? null : inside ? repo : memory.at;
  const { base, mine } = useMemo(() => standing({ kept, memory, who, brought }), [kept, memory, who, brought]);
  const now = page ? preset('today', mine.size) : mine;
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
    const from = standing(latest.current).base;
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
      const [at, l] = [seenFrom(k, m, from).at, standing(latest.current).base];
      if (goIn() && !sameLine(l, standing(latest.current).base)) keep(at, l);
      last.current = { ...last.current, who: latest.current.who };
    }
    edit(by, shared || id === 'list', names);
  };
  const { saved } = kept;
  const own = seen.saved.find((s) => s.id === seen.at);
  const home = (l: Layout) => placeOf(l, 'list')!;
  /** Puts a whole layout on screen: for the repository you are in, or else as your usual one. */
  const choose = (at: string, l: Layout, all: Partial<Kept> = {}) => {
    const { inside: here, memory: m } = latest.current;
    // From outside a PR it is your usual one, so that is what you see next.
    if (!here && m.at) change({ who: null, memory: { ...m, at: null } });
    change({ brought: null });
    keep(at, l, all);
  };
  const nameOf = (id: string): string | undefined => {
    // A panel of a plugin that is off keeps its place, but does not stand there empty.
    if (id.startsWith(PLUGIN)) return hasPanel(id) ? id.slice(PLUGIN.length) : undefined;
    return NAMES.get(id) ?? (Object.hasOwn(kept.names, id) ? kept.names[id] : undefined);
  };
  const shared: Shared = {
    name: own?.name ?? PRESETS[isLayout(seen.at) ? seen.at : 'today'].name,
    line: toLine(base),
    names: Object.fromEntries(
      extrasOf(base).map((id) => [id, nameOf(id) ?? own?.names[id] ?? id.slice(id.indexOf('/') + 1)]),
    ),
  };
  const [removed, setRemoved] = useState<{ at: number; layout: Saved; usual: boolean } | null>(null);
  const add = (layout: Shared) => {
    const id = newId();
    choose(id, fromLine(layout.line)!, { saved: [...saved, { ...layout, id }] });
  };
  /** Brings a panel to the front, also when its place is folded or shows another one. */
  const turn = (what: string) => {
    const l = standing(latest.current).mine;
    // A log without a place of its own opens under the code.
    const id = what === LOG && !placeOf(l, LOG) ? 'code' : what;
    const place = placeOf(l, id);
    if (page || !place) return;
    // The bottom stands under the code, so it is out of sight together with it.
    const code = placeOf(l, 'code')!;
    const front = place === 'bottom' && l.way === 'one' && code === 'middle' ? 'code' : id;
    if (placeOf(l, front) === 'middle') setTab(front);
    open(id);
  };
  const open = (id: string) => {
    const { kept: k, memory: m, who: to, brought: b } = latest.current;
    const l = standing(latest.current).mine;
    const next = bring(l, id);
    if (next === l) return;
    if (hasOwn(k, m, to)) change({ brought: { who: to, ids: [...(b?.who === to ? b.ids : []), id] } });
    else change({ kept: keptAs(k, k.at, next) });
  };
  const turnLatest = useRef(turn);
  turnLatest.current = turn;
  /** You went on in the PR, or pressed something in this panel. It stays in sight when another layout comes. */
  const enter = (panel?: string) => {
    if (goInLatest.current() && panel) turnLatest.current(panel);
  };
  const enterLatest = useRef(enter);
  enterLatest.current = enter;
  useEffect(() => {
    // Before the press does its work, so that this already goes to the layout that comes.
    const press = (e: MouseEvent) => {
      const panel = e.target instanceof Element && e.target.closest<HTMLElement>('.panel')?.dataset.panel;
      if (panel && panel !== 'list') enterLatest.current(panel);
    };
    addEventListener('click', press, true);
    return () => removeEventListener('click', press, true);
  }, []);
  // Focus mode goes from PR to PR by itself, so nothing is pressed.
  useEffect(() => {
    if (inside) goInLatest.current();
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
    chosen: seen.at,
    title: shared.name,
    /** Your widths go along from one built-in layout to the next. One of your own has widths of its own. */
    choose: (id: string) => {
      const from = inside ? seen : kept;
      const to = layoutOf({ ...from, at: id });
      const { size } = inside ? base : layoutOf(kept);
      choose(id, isLayout(id) && isLayout(from.at) ? { ...to, size } : to);
    },
    /** Your own layouts, and which of them you are in. What you change in one is kept at once. */
    saved: seen.saved,
    own,
    /** The one you are in, to give away or to keep under a name. */
    shared,
    add,
    saveAs: (name: string) => add({ ...shared, name: cleanName(name) || shared.name }),
    rename: (name: string) =>
      change({
        kept: { ...kept, saved: saved.map((s) => (s.id === own?.id ? { ...s, name: cleanName(name) || s.name } : s)) },
      }),
    removed: removed?.layout,
    remove: () => {
      const layout = saved.find((s) => s.id === own?.id);
      if (!layout) return;
      const usual = kept.at === layout.id;
      setRemoved({ at: saved.indexOf(layout), layout, usual });
      change({ kept: { ...kept, at: usual ? 'today' : kept.at, saved: saved.filter((s) => s !== layout) } });
    },
    bringBack: () => {
      if (!removed) return;
      const { at, layout, usual } = removed;
      change({ kept: { ...kept, at: usual ? layout.id : kept.at, saved: saved.toSpliced(at, 0, layout) } });
      setRemoved(null);
    },
    at: page ? 'today' : seen.at,
    now,
    /** Your layout, also while a settings page stands in front of it. */
    mine,
    /** The built-in layouts in which you moved something. */
    changed: (id: string) => isLayout(id) && isChanged(id, id === seen.at ? base : layoutOf({ ...seen, at: id })),
    putBack: () => {
      if (!isLayout(seen.at)) return;
      change({ brought: null });
      keep(seen.at, preset(seen.at, base.size));
    },
    /** What a panel is called, also on a PR that does not have it. Undefined for one that Sift does not know. */
    nameOf,
    move: (id: string, name: string, to: Place, near?: { id: string; after: boolean }) =>
      editPanel(
        id,
        (l) => move(l, id, to, near),
        // The list has the room that is left when the code is beside it.
        id === 'code' && [to, placeOf(mine, id)].includes(home(mine)),
        isCore(id) ? undefined : { [id]: name },
      ),
    step: (id: string, by: 1 | -1) =>
      editPanel(id, (l) => step(l, id, by), id === 'code' && placeOf(mine, id) === home(mine)),
    toBrief: (id: string) => editPanel(id, (l) => toBrief(l, id)),
    hide: (id: string, name: string) => {
      const b = latest.current.brought;
      if (b) change({ brought: { ...b, ids: b.ids.filter((x) => x !== id) } });
      editPanel(id, (l) => hide(l, id), false, { [id]: name });
    },
    /** Folds a place that is open on screen, and opens one that is folded. */
    fold: (place: Place) => {
      const { mine: l } = standing(latest.current);
      const shut = l.folded.includes(place);
      const b = latest.current.brought;
      if (b) change({ brought: { ...b, ids: withoutPlace(l, b.ids, place) } });
      edit((x) => (x.folded.includes(place) === shut ? fold(x, place) : x), place === home(l));
    },
    setWay: (way: Way) => edit((l) => (l.way === way ? l : { ...l, way }), home(mine) === 'middle'),
    resize: (by: Partial<Size>) => {
      const { [home(mine)]: usual, ...rest } = by;
      if (usual !== undefined) edit((l) => ({ ...l, size: { ...l.size, [home(l)]: usual } }), true);
      if (Object.keys(rest).length) edit((l) => ({ ...l, size: { ...l.size, ...rest } }));
    },
    tab,
    turn,
    /** Brings a section to the front wherever it is. In the brief it is unfolded. */
    show: (id: string) => {
      const l = standing(latest.current).mine;
      if (placeOf(l, id)) return turn(id);
      if (placeOf(l, 'brief') === 'middle') setTab('brief');
      open(id);
      openSection(id);
    },
    /** Has a section that you hid stand in the brief again. */
    unhide: (id: string) => editPanel(id, (l) => toBrief(l, id)),
    /** You are in the PR now, and no longer passing it. */
    enter,
    /** The repository whose layout is on screen. */
    who,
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
    /** Nothing can be approved while its code is out of sight. */
    hidesCode: !page && isHidden(now, tab, 'code'),
  };
}

/** Whether a panel is folded away, or behind another one in the middle. */
export function isHidden(l: Layout, tab: string, id: string) {
  const place = placeOf(l, id);
  if (!place || l.folded.includes(place)) return true;
  if (place !== 'middle' || l.way !== 'one') return false;
  // The tab may be of a panel that has moved away since. Then the first one is in front.
  return (l.middle.includes(tab) ? tab : l.middle[0]) !== id;
}
