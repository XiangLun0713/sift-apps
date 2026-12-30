import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { RemarkState } from '../app/useRemarks';
import type { Rows } from '../app/useRows';
import { read, useSetting } from '../settings';
import { listOf, repoIn, toLists } from '../shell/lists';
import { isPage, pageOf } from '../shell/slots';
import type { Shell } from '../shell/useShell';
import {
  cleanName,
  CORE,
  extrasOf,
  fold,
  fromLine,
  hide,
  isChanged,
  isCore,
  isLayout,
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
  toLine,
  type Way,
} from './layouts';
import { drawn, type Form, frontOf, isHidden, onePage } from './narrow';
import { canTurnOff } from './parts';
import { COMMENTS, LOG, PLUGIN, pluginName, SECTIONS } from './places';
import { pressIn } from './press';
import { useForm } from './useForm';
import { useKept } from './useKept';

const NAMES = new Map(Object.entries({ ...CORE, ...SECTIONS }));
const isIn = (setting: 'plugins' | 'off', id: string) => {
  const all = read<unknown>(setting, []);
  return Array.isArray(all) && all.includes(id);
};
/** Whether a plugin is on in this repository, or without one in any of them. */
function isPluginOn(id: string, repo: string | null) {
  const lists = toLists(read<unknown>('repo-plugins', {}));
  const own = listOf(lists, repo);
  if (own) return own.on.includes(id);
  return isIn('plugins', id) || (repo === null && Object.values(lists).some((l) => l.on.includes(id)));
}
/** Whether this Sift can fill a panel, as far as the switches of the parts and the plugins say. */
export const hasPanel = (id: string, repo: string | null = null) =>
  id.startsWith(PLUGIN)
    ? isPluginOn(id.slice(PLUGIN.length), repo)
    : NAMES.has(id) && !(canTurnOff(id) && isIn('off', id));
const newId = () => `own-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;

/** How wide the settings start, in pixels. */
const PAGE = 540;
/** The release notes have only a list there, and their pictures need the room. */
const NEWS = pageOf('news', 'news');
const NARROW = 320;

export type LayoutState = ReturnType<typeof useLayout>;
/**
 * Which panel stands where. Only you change it: a repository gets back what you left there, and only once you are in one
 * of its PRs. `text` is the text size, and `off` the panels that another setting turns off. With `sheet`, a PR is one page.
 */
export function useLayout(
  rows: Rows,
  { openSection }: Shell,
  { saying }: RemarkState,
  notices: Notices,
  text: number,
  off: string[],
  sheet: boolean,
) {
  const has = (id: string) => !off.includes(id) && hasPanel(id, repoIn(rows));
  /** Whether you turned a panel off, or never turned it on. */
  const isOff = (id: string) => (id.startsWith(PLUGIN) || NAMES.has(id)) && !has(id);
  const { selected, running } = rows;
  /** The panel in front where the middle shows one at a time. */
  const [last, setTab] = useState('brief');
  /** The settings page whose right column is in front of the page itself. */
  const [beside, setBeside] = useState<string | null>(null);
  // The settings pages have no other shape than three columns.
  const page = isPage(selected);
  /** Settings have a width of their own, because a PR needs the room for its code. */
  const [wide, setWide] = useSetting('pageWidth', PAGE);
  const [newsWide, setNewsWide] = useSetting('newsWidth', NARROW);
  const news = selected === NEWS;
  const tab = !page ? last : beside === selected ? 'code' : 'brief';
  const { form: room, over: asked, setOver } = useForm(text, selected, (next) => reform(next));
  /** One page needs no more than a narrow window does: its list lies over it too. */
  const form = sheet ? 'one' : room;
  /** What the window has room for. A panel that is off takes none, but a comment you are writing is never out of sight. */
  const fits = (l: Layout): Layout => ({
    ...l,
    right: l.right.filter((id) => !isOff(id) || (id === COMMENTS && !!saying)),
  });
  const draw = (l: Layout) => (sheet ? onePage(fits(l)) : drawn(form === 'wide' ? l : fits(l), form));
  const all = useKept(rows, notices, draw);
  const { kept, seen, base, mine, inside, edit, editPanel } = all;
  const { saved } = kept;
  const own = seen.saved.find((s) => s.id === seen.at);
  const home = placeOf(mine, 'list')!;
  const now = page ? preset('today', { ...mine.size, middle: news ? newsWide : wide }) : mine;
  const shown = draw(now);
  const reform = (next: Form) => {
    const { tabs, ...l } = drawn(fits(now), next);
    const at = document.activeElement?.closest<HTMLElement>('[data-panel]')?.dataset.panel ?? '';
    const front = frontOf({ ...l, tabs }, at);
    const reads = !isHidden(shown, tab, 'code') && !!document.getElementById('diff')?.scrollTop;
    // What you write in stays in front. Without that, the code does once you have started to read it.
    if (tabs.includes(front)) pick(front);
    else if (reads && tabs.includes('code')) pick('code');
  };
  const nameOf = (id: string): string | undefined => {
    // A panel that is off keeps its place, but does not stand there empty.
    if (id.startsWith(PLUGIN)) return has(id) ? pluginName(id) : undefined;
    if (NAMES.has(id)) return has(id) ? NAMES.get(id) : undefined;
    return Object.hasOwn(kept.names, id) ? kept.names[id] : undefined;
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
    all.choose(id, fromLine(layout.line)!, { saved: [...saved, { ...layout, id }] });
  };
  /** Adds one, and the layout you are in stays. */
  const keep = (layout: Shared) => {
    const id = newId();
    all.change({ ...kept, saved: [...saved, { ...layout, id }] });
    return id;
  };
  const pick = (id: string) => (page ? setBeside(id === 'code' ? selected : null) : setTab(id));
  // Focus mode has no list to lay over the rest.
  const small = form === 'one' && !running;
  const over = asked && small;
  /** Lays the list over the rest where it is only a strip. */
  const lay = useCallback((on: boolean) => setOver(on && small), [setOver, small]);
  const toFront = (what: string) => {
    const id = sheet && what === 'brief' ? 'code' : what;
    lay(false);
    const d = page ? shown : draw(all.mineNow());
    const front = frontOf(d, id);
    // Without tabs now, it is still the one in front in a layout that has them.
    if (d.tabs.length ? d.tabs.includes(front) : placeOf(d, front) === 'middle') pick(front);
  };
  /** Brings a panel to the front, also when its place is folded or shows another one. */
  const turn = (what: string) => {
    const l = all.mineNow();
    // A log without a place of its own opens under the code.
    const id = what === LOG && !placeOf(l, LOG) ? 'code' : what;
    if (id === 'list' && form === 'one') return lay(true);
    if (!placeOf(page ? now : l, id)) return;
    toFront(id);
    if (!page) all.open(id);
  };
  /** Brings a section to the front wherever it is. In the brief it is unfolded. */
  const show = (id: string) => {
    if (placeOf(all.mineNow(), id)) return turn(id);
    toFront('brief');
    all.open(id);
    openSection(id);
  };
  /** You went on in the PR, or pressed something in this panel. It stays in sight when another layout comes. */
  const enter = (panel?: string, section?: string) => {
    if (!all.goIn() || !panel) return;
    if (!section || placeOf(all.mineNow(), section)) return show(section ?? panel);
    // It stands in the brief as before, folded or not.
    toFront('brief');
    all.open(section);
  };
  const enterLatest = useRef(enter);
  enterLatest.current = enter;
  useEffect(() => {
    // Before the press does its work, so that this already goes to the layout that comes.
    const press = (e: MouseEvent) => pressIn(e, (...where) => enterLatest.current(...where));
    addEventListener('click', press, true);
    return () => removeEventListener('click', press, true);
  }, []);
  return {
    chosen: seen.at,
    title: shared.name,
    /** Your widths go along from one built-in layout to the next. One of your own has widths of its own. */
    choose: (id: string) => {
      const from = inside ? seen : kept;
      const to = layoutOf({ ...from, at: id });
      const { size } = inside ? base : layoutOf(kept);
      all.choose(id, isLayout(id) && isLayout(from.at) ? { ...to, size } : to);
    },
    /** Your own layouts, and which of them you are in. What you change in one is kept at once. */
    saved: seen.saved,
    own,
    /** The one you are in, to give away or to keep under a name. */
    shared,
    add,
    /** Your own as they are kept, and not as you left them in a repository. */
    yours: saved,
    keep,
    /** Puts another one in place of one of yours. With `copy`, the one before stays under that name. */
    swap: (id: string, layout: Shared, copy: string | null) =>
      all.change({
        ...kept,
        saved: saved.flatMap((s) =>
          s.id === id ? [{ ...layout, id }, ...(copy ? [{ ...s, name: cleanName(copy), id: newId() }] : [])] : [s],
        ),
      }),
    saveAs: (name: string) => add({ ...shared, name: cleanName(name) || shared.name }),
    rename: (name: string) =>
      all.change({
        ...kept,
        saved: saved.map((s) => (s.id === own?.id ? { ...s, name: cleanName(name) || s.name } : s)),
      }),
    removed: removed?.layout,
    remove: (id = own?.id) => {
      const layout = saved.find((s) => s.id === id);
      if (!layout) return;
      const usual = kept.at === layout.id;
      setRemoved({ at: saved.indexOf(layout), layout, usual });
      all.change({ ...kept, at: usual ? 'today' : kept.at, saved: saved.filter((s) => s !== layout) });
    },
    bringBack: () => {
      if (!removed) return;
      const { at, layout, usual } = removed;
      all.change({ ...kept, at: usual ? layout.id : kept.at, saved: saved.toSpliced(at, 0, layout) });
      setRemoved(null);
    },
    at: page ? 'today' : seen.at,
    /** The layout you chose, and as this window shows it. */
    now,
    shown,
    form,
    sheet,
    /** Whether the list lies over the rest, where it is only a strip. */
    over,
    lay,
    /** Your layout, also while a settings page stands in front of it. */
    mine,
    /** The built-in layouts in which you moved something. */
    changed: (id: string) => isLayout(id) && isChanged(id, id === seen.at ? base : layoutOf({ ...seen, at: id })),
    putBack: () => isLayout(seen.at) && all.putBack(preset(seen.at, base.size)),
    /** What a panel is called, also on a PR that does not have it. Undefined for one that Sift does not know. */
    nameOf,
    isOff,
    /** Where a panel stands in your usual layout, or in the one of a repository. */
    standsIn: all.standsIn,
    /** Has it stand elsewhere in one repository, or in your usual layout and in all repositories but `not`. */
    stand: all.stand,
    move: (id: string, name: string, to: Place, near?: { id: string; after: boolean }) => {
      // The list has the room that is left when the code is beside it.
      const shares = id === 'code' && [to, placeOf(mine, id)].includes(home);
      editPanel(id, (l) => move(l, id, to, near), shares, isCore(id) ? undefined : { [id]: name });
      // It may land under a tab now.
      if (form !== 'wide') setTab(id);
    },
    step: (id: string, by: 1 | -1) =>
      editPanel(id, (l) => step(l, id, by), id === 'code' && placeOf(mine, id) === home),
    toBrief: (id: string) => {
      editPanel(id, (l) => toBrief(l, id));
      if (form !== 'wide') setTab('brief');
    },
    hide: (id: string, name: string) => {
      all.letGo({ id });
      editPanel(id, (l) => hide(l, id), false, { [id]: name });
    },
    /** Folds a place that is open on screen, and opens one that is folded. */
    fold: (place: Place) => {
      if (form === 'one' && place === 'left') return lay(!over);
      const shut = all.mineNow().folded.includes(place);
      all.letGo({ place });
      edit((l) => (l.folded.includes(place) === shut ? fold(l, place) : l), place === home);
    },
    setWay: (way: Way) => edit((l) => (l.way === way ? l : { ...l, way }), home === 'middle'),
    resize: ({ middle, ...others }: Partial<Size>) => {
      if (page && middle !== undefined) (news ? setNewsWide : setWide)(middle);
      const by = page || middle === undefined ? others : { ...others, middle };
      const { [home]: usual, ...rest } = by as Partial<Size>;
      if (usual !== undefined) edit((l) => ({ ...l, size: { ...l.size, [home]: usual } }), true);
      if (Object.keys(rest).length) edit((l) => ({ ...l, size: { ...l.size, ...rest } }));
    },
    tab,
    turn,
    show,
    /** Has a section that you hid stand in the brief again. */
    unhide: (id: string) => editPanel(id, (l) => toBrief(l, id)),
    /** You are in the PR now, and no longer passing it. */
    enter,
    /** The repository whose layout is on screen. */
    who: all.who,
    byRepo: all.byRepo,
    /** Nothing can be approved while its code is out of sight. */
    hidesCode: !page && (over || isHidden(shown, tab, 'code')),
    hidesBrief: !page && isHidden(shown, tab, sheet ? 'code' : 'brief'),
  };
}
