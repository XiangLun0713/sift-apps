import { useCallback, useMemo, useState } from 'react';
import type { RemarkState } from '../app/useRemarks';
import type { Rows } from '../app/useRows';
import { read, useSetting } from '../settings';
import { isPage } from '../shell/slots';
import type { Shell } from '../shell/useShell';
import {
  cleanName,
  CORE,
  extrasOf,
  fold,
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
import { drawn, frontOf, isHidden } from './narrow';
import { canTurnOff } from './parts';
import { COMMENTS, LOG, PLUGIN, pluginName, SECTIONS } from './places';
import { useForm } from './useForm';

const NAMES = new Map(Object.entries({ ...CORE, ...SECTIONS }));
const isIn = (setting: 'plugins' | 'off', id: string) => {
  const all = read<unknown>(setting, []);
  return Array.isArray(all) && all.includes(id);
};
/** Whether this Sift can fill a panel: one of its own that you did not turn off, or a plugin that you turned on. */
export const hasPanel = (id: string) =>
  id.startsWith(PLUGIN)
    ? isIn('plugins', id.slice(PLUGIN.length))
    : NAMES.has(id) && !(canTurnOff(id) && isIn('off', id));
/** Whether you turned a panel off, or never turned its plugin on. */
export const isOff = (id: string) => (id.startsWith(PLUGIN) || NAMES.has(id)) && !hasPanel(id);
const newId = () => `own-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;

const old = () =>
  fromOld({ layout: read('layout', 'today'), under: read('under', null), widths: read<unknown>('widths', null) });

/** The layout with this id as it stands now, and you in it. */
const keptAs = (kept: Kept, at: string, l: Layout): Kept =>
  isLayout(at)
    ? { ...kept, at, own: { ...kept.own, [at]: toLine(l) } }
    : { ...kept, at, saved: kept.saved.map((s) => (s.id === at ? { ...s, line: toLine(l) } : s)) };

export type LayoutState = ReturnType<typeof useLayout>;
/** Which panel stands where. Only you change it: nothing here looks at the PR. `text` is the text size. */
export function useLayout({ selected, running }: Rows, { openSection }: Shell, { saying }: RemarkState, text: number) {
  const [raw, save] = useSetting<unknown>('panels', null);
  const kept = useMemo<Kept>(() => toKept(raw) ?? old(), [raw]);
  const mine = useMemo(() => layoutOf(kept), [kept]);
  /** The panel in front where the middle shows one at a time. */
  const [last, setTab] = useState('brief');
  /** The settings page whose right column is in front of the page itself. */
  const [beside, setBeside] = useState<string | null>(null);
  // The settings pages have no other shape than three columns.
  const page = isPage(selected);
  const now = page ? preset('today', mine.size) : mine;
  const tab = !page ? last : beside === selected ? 'code' : 'brief';

  const set = (next: Layout, names = kept.names) => {
    if (next !== mine) save({ ...keptAs(kept, kept.at, next), names });
  };
  const keep = (at: string, l: Layout) => save(keptAs(kept, at, l));
  const { saved } = kept;
  const own = saved.find((s) => s.id === kept.at);
  const nameOf = (id: string): string | undefined => {
    // A panel that is off keeps its place, but does not stand there empty.
    if (id.startsWith(PLUGIN)) return hasPanel(id) ? pluginName(id) : undefined;
    if (NAMES.has(id)) return hasPanel(id) ? NAMES.get(id) : undefined;
    return Object.hasOwn(kept.names, id) ? kept.names[id] : undefined;
  };
  const shared: Shared = {
    name: own?.name ?? PRESETS[isLayout(kept.at) ? kept.at : 'today'].name,
    line: toLine(mine),
    names: Object.fromEntries(
      extrasOf(mine).map((id) => [id, nameOf(id) ?? own?.names[id] ?? id.slice(id.indexOf('/') + 1)]),
    ),
  };
  const [removed, setRemoved] = useState<{ at: number; layout: Saved } | null>(null);
  const add = (layout: Shared) => {
    const id = newId();
    save({ ...kept, at: id, saved: [...saved, { ...layout, id }] });
  };
  const pick = (id: string) => (page ? setBeside(id === 'code' ? selected : null) : setTab(id));
  /** What the window has room for. A panel that is off takes none, but a comment you are writing is never out of sight. */
  const fits = { ...now, right: now.right.filter((id) => !isOff(id) || (id === COMMENTS && !!saying)) };
  const {
    form,
    over: asked,
    setOver,
  } = useForm(text, selected, (next) => {
    const { tabs, ...l } = drawn(fits, next);
    const at = document.activeElement?.closest<HTMLElement>('[data-panel]')?.dataset.panel ?? '';
    const front = frontOf({ ...l, tabs }, at);
    const reads = !isHidden(shown, tab, 'code') && !!document.getElementById('diff')?.scrollTop;
    // What you write in stays in front. Without that, the code does once you have started to read it.
    if (tabs.includes(front)) pick(front);
    else if (reads && tabs.includes('code')) pick('code');
  });
  const shown = form === 'wide' ? drawn(now, form) : drawn(fits, form);
  // Focus mode has no list to lay over the rest.
  const small = form === 'one' && !running;
  const over = asked && small;
  /** Lays the list over the rest where it is only a strip. */
  const lay = useCallback((on: boolean) => setOver(on && small), [setOver, small]);
  /** The places that stay folded once this panel is in front. */
  const shutAfter = (id: string) => {
    const place = placeOf(shown, id);
    // The bottom stands under the code, so it is out of sight together with it.
    const need = [place, ...(place === 'bottom' ? [placeOf(shown, 'code')] : [])].filter(
      (p) => p && shown.folded.includes(p),
    );
    return mine.folded.filter((p) => !need.includes(p));
  };
  const toFront = (id: string) => {
    lay(false);
    const front = frontOf(shown, id);
    // Without tabs now, it is still the one in front in a layout that has them.
    if (shown.tabs.length ? shown.tabs.includes(front) : placeOf(shown, front) === 'middle') pick(front);
  };
  /** Brings a panel to the front, also when its place is folded or shows another one. */
  const turn = (what: string) => {
    // A log without a place of its own opens under the code.
    const id = what === LOG && !placeOf(mine, LOG) ? 'code' : what;
    if (id === 'list' && form === 'one') return lay(true);
    if (!placeOf(now, id)) return;
    toFront(id);
    if (page) return;
    const shut = shutAfter(id);
    if (shut.length < mine.folded.length) set({ ...mine, folded: shut });
  };
  return {
    chosen: kept.at,
    title: shared.name,
    /** Your widths go along from one built-in layout to the next. One of your own has widths of its own. */
    choose: (id: string) => {
      const to = layoutOf({ ...kept, at: id });
      keep(id, isLayout(id) && !own ? { ...to, size: mine.size } : to);
    },
    /** Your own layouts, and which of them you are in. What you change in one is kept at once. */
    saved,
    own,
    /** The one you are in, to give away or to keep under a name. */
    shared,
    add,
    saveAs: (name: string) => add({ ...shared, name: cleanName(name) || shared.name }),
    rename: (name: string) =>
      save({ ...kept, saved: saved.map((s) => (s === own ? { ...s, name: cleanName(name) || s.name } : s)) }),
    removed: removed?.layout,
    remove: () => {
      if (!own) return;
      setRemoved({ at: saved.indexOf(own), layout: own });
      save({ ...kept, at: 'today', saved: saved.filter((s) => s !== own) });
    },
    bringBack: () => {
      if (!removed) return;
      save({ ...kept, at: removed.layout.id, saved: saved.toSpliced(removed.at, 0, removed.layout) });
      setRemoved(null);
    },
    at: page ? 'today' : kept.at,
    /** The layout you chose, and as this window shows it. */
    now,
    shown,
    form,
    /** Whether the list lies over the rest, where it is only a strip. */
    over,
    lay,
    /** Your layout, also while a settings page stands in front of it. */
    mine,
    /** The built-in layouts in which you moved something. */
    changed: (id: string) => isLayout(id) && isChanged(id, layoutOf({ ...kept, at: id })),
    putBack: () => isLayout(kept.at) && keep(kept.at, preset(kept.at, mine.size)),
    /** What a panel is called, also on a PR that does not have it. Undefined for one that Sift does not know. */
    nameOf,
    move: (id: string, name: string, to: Place, near?: { id: string; after: boolean }) => {
      set(move(mine, id, to, near), isCore(id) ? kept.names : { ...kept.names, [id]: name });
      // It may land under a tab now.
      if (form !== 'wide') setTab(id);
    },
    step: (id: string, by: 1 | -1) => set(step(mine, id, by)),
    toBrief: (id: string) => {
      set(toBrief(mine, id));
      if (form !== 'wide') setTab('brief');
    },
    hide: (id: string, name: string) => set(hide(mine, id), { ...kept.names, [id]: name }),
    fold: (place: Place) => {
      if (form === 'one' && place === 'left') lay(!over);
      else set(fold(mine, place));
    },
    setWay: (way: Way) => set({ ...mine, way }),
    resize: (by: Partial<Size>) => set({ ...mine, size: { ...mine.size, ...by } }),
    tab,
    turn,
    /** Brings a section to the front wherever it is. In the brief it is unfolded. */
    show: (id: string) => {
      if (placeOf(mine, id)) return turn(id);
      toFront('brief');
      const shut = shutAfter('brief');
      if (mine.hidden.includes(id) || shut.length < mine.folded.length) set({ ...toBrief(mine, id), folded: shut });
      openSection(id);
    },
    /** Nothing can be approved while its code is out of sight. */
    hidesCode: !page && (over || isHidden(shown, tab, 'code')),
  };
}
