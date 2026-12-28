import { cleanPins, type Pins } from '../home/tools';
import { COMMENTS, LOG, PLUGIN, pluginName, SECTIONS } from './places';

export const PLACES = ['left', 'middle', 'right', 'bottom'] as const;
export type Place = (typeof PLACES)[number];
/** The parts that every layout has. They can move, but they cannot be hidden. */
export const CORE = { list: 'Pull requests', brief: 'Brief', code: 'Code' } as const;
export const isCore = (id: string) => Object.hasOwn(CORE, id);

/** How the panels in the middle stand. */
export const WAYS = { beside: 'Side by side', over: 'One above the other', one: 'One at a time' } as const;
export type Way = keyof typeof WAYS;
/** In pixels. In the middle it is the width of each panel beside the code. Without a height, the bottom takes a part of the window. */
export type Size = { left: number; middle: number; right: number; bottom: number | null };
export const LIMITS: Record<Place, { start: number; min: number; max: number }> = {
  left: { start: 300, min: 220, max: 480 },
  middle: { start: 450, min: 320, max: 720 },
  right: { start: 450, min: 240, max: 720 },
  bottom: { start: 286, min: 120, max: 640 },
};
const SIZE: Size = { left: 300, middle: 450, right: 450, bottom: null };

/** Which panels stand where, and in which order. A section that is in no place and not hidden stands folded in the brief. */
export type Layout = Record<Place, string[]> & { way: Way; hidden: string[]; folded: Place[]; size: Size };
type Preset = { name: string; about: string; key: string } & Partial<Omit<Layout, 'size'>>;
/** Today comes first, because it is what a new user sees. */
export const PRESETS = {
  today: { name: 'Today', about: 'List, brief and code', key: '1', left: ['list'], middle: ['brief', 'code'] },
  fast: {
    name: 'Fast lane',
    about: 'The brief over the code',
    key: '2',
    left: ['list'],
    middle: ['brief', 'code'],
    way: 'over',
  },
  deep: {
    name: 'Deep read',
    about: 'The code first, the brief on the right',
    key: '3',
    left: ['list'],
    middle: ['code'],
    right: ['brief'],
  },
  red: {
    name: 'Broken build',
    about: 'The check log beside the code',
    key: '4',
    left: ['list'],
    middle: [LOG, 'code'],
    bottom: ['brief'],
  },
  talk: {
    name: 'Conversation',
    about: 'The comments over the brief',
    key: '6',
    left: ['list'],
    middle: [COMMENTS, 'brief'],
    right: ['code'],
    way: 'over',
  },
  corner: {
    name: 'Small corner',
    about: 'One part at a time',
    key: '7',
    left: ['list'],
    middle: ['brief', 'code', COMMENTS],
    way: 'one',
  },
} satisfies Record<string, Preset>;
export type LayoutId = keyof typeof PRESETS;
export const LAYOUT_IDS = Object.keys(PRESETS) as LayoutId[];
export const isLayout = (id: unknown): id is LayoutId => typeof id === 'string' && Object.hasOwn(PRESETS, id);

export function preset(id: LayoutId, size: Size = SIZE): Layout {
  const { left = [], middle = [], right = [], bottom = [], way = 'beside' }: Preset = PRESETS[id];
  return { left, middle, right, bottom, way, hidden: [], folded: [], size };
}

export const placeOf = (l: Layout, id: string) => PLACES.find((p) => l[p].includes(id));
const without = (l: Layout, id: string): Layout => {
  const rest = (all: string[]) => all.filter((x) => x !== id);
  return {
    ...l,
    left: rest(l.left),
    middle: rest(l.middle),
    right: rest(l.right),
    bottom: rest(l.bottom),
    hidden: rest(l.hidden),
  };
};
/** Puts a panel last in a place, or beside another one that is there. */
export function move(l: Layout, id: string, to: Place, near?: { id: string; after: boolean }): Layout {
  if (near?.id === id) return l;
  const next = without(l, id);
  const all = [...next[to]];
  const at = near ? all.indexOf(near.id) : -1;
  all.splice(at < 0 ? all.length : at + (near?.after ? 1 : 0), 0, id);
  return { ...next, [to]: all, folded: l.folded.filter((p) => p !== to) };
}
/** Back to the brief, folded among the others. */
export const toBrief = (l: Layout, id: string) =>
  isCore(id) || !(placeOf(l, id) || l.hidden.includes(id)) ? l : without(l, id);
export const hide = (l: Layout, id: string): Layout =>
  isCore(id) ? l : { ...without(l, id), hidden: [...l.hidden.filter((x) => x !== id), id] };
export const fold = (l: Layout, place: Place): Layout => ({
  ...l,
  folded: l.folded.includes(place) ? l.folded.filter((p) => p !== place) : [...l.folded, place],
});
/** Moves a panel past the one before or behind it in its place. */
export function step(l: Layout, id: string, by: 1 | -1): Layout {
  const place = placeOf(l, id);
  const next = place && l[place][l[place].indexOf(id) + by];
  return next ? move(l, id, place, { id: next, after: by > 0 }) : l;
}

/** One line of text, such as `left=list|middle=brief,code|way=beside|size=300,450,450,`. A name it does not know stays in it. */
export function toLine(l: Layout): string {
  const { left, middle, right, bottom } = l.size;
  const names = [...PLACES, 'hidden' as const, 'folded' as const].flatMap((k) =>
    l[k].length ? [`${k}=${l[k].map(encodeURIComponent).join(',')}`] : [],
  );
  return [...names, `way=${l.way}`, `size=${[left, middle, right, bottom ?? ''].join(',')}`].join('|');
}
const within = (place: Place, n: number) => {
  const { min, max } = LIMITS[place];
  return Math.round(Math.max(min, Math.min(max, n)));
};
/** Null when the line is broken: a part is missing, or stands in two places. */
export function fromLine(line: unknown): Layout | null {
  if (typeof line !== 'string') return null;
  const parts = new Map(line.split('|').map((p) => [p.split('=')[0]!, p.slice(p.indexOf('=') + 1)]));
  try {
    const names = (k: string) => (parts.get(k) || '').split(',').filter(Boolean).map(decodeURIComponent);
    const [left, middle, right, bottom, hidden] = [...PLACES, 'hidden'].map(names) as [
      string[],
      string[],
      string[],
      string[],
      string[],
    ];
    const placed = [...left, ...middle, ...right, ...bottom];
    const all = [...placed, ...hidden];
    const way = parts.get('way') ?? '';
    if (new Set(all).size < all.length || !Object.hasOwn(WAYS, way)) return null;
    if (!Object.keys(CORE).every((id) => placed.includes(id))) return null;
    const sizes = (parts.get('size') ?? '').split(',').map(Number);
    const size = (place: Place, i: number) => within(place, sizes[i] || LIMITS[place].start);
    return {
      left,
      middle,
      right,
      bottom,
      hidden,
      way: way as Way,
      folded: PLACES.filter((p) => names('folded').includes(p)),
      size: {
        left: size('left', 0),
        middle: size('middle', 1),
        right: size('right', 2),
        bottom: sizes[3] ? within('bottom', sizes[3]) : null,
      },
    };
  } catch {
    return null;
  }
}
/** Whether something stands elsewhere than in the layout you started from. A width is not a move. */
export function isChanged(id: LayoutId, l: Layout) {
  const plain = preset(id, l.size);
  return toLine(plain) !== toLine(l);
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texts = (x: unknown) =>
  Object.fromEntries(
    Object.entries(isRecord(x) ? x : {}).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

export const LONGEST_NAME = 40;
/** One short line of plain text, or nothing when there is none in it. */
export const cleanName = (name: unknown) => {
  const text = typeof name === 'string' ? name.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim() : '';
  return [...text].slice(0, LONGEST_NAME).join('').trim();
};
/** The panels a layout has beside the three that every layout has. */
export const extrasOf = (l: Layout) => [...PLACES.flatMap((p) => l[p]), ...l.hidden].filter((id) => !isCore(id));

/** A layout as it can be given away: its name, its line, and what its panels are called. One from before pins has none. */
export type Shared = { name: string; line: string; names: Record<string, string>; pins?: Pins };
/** One of your own. Its id is never used again, so whatever points at it can't end up at another one. */
export type Saved = Shared & { id: string };
/** Everything from outside goes through here. Only a line that can be read comes out, written anew, and names for its panels. */
export function cleanShared(raw: unknown): Shared | null {
  const read = isRecord(raw) ? fromLine(raw.line) : null;
  if (!read || !isRecord(raw)) return null;
  // The stack is a line in the brief. It can't be moved or hidden by hand, so not by a code either.
  const l = extrasOf(read)
    .filter((id) => id.startsWith('stack/'))
    .reduce(toBrief, read);
  const given = new Map(Object.entries(texts(raw.names)));
  // A panel that Sift knows is called what it is, whatever the code says. So nothing can pass for something else.
  const called = (id: string) =>
    (Object.hasOwn(SECTIONS, id) && SECTIONS[id]) ||
    (!id.startsWith(PLUGIN) && cleanName(given.get(id))) ||
    cleanName(id.startsWith(PLUGIN) ? pluginName(id) : id.slice(id.indexOf('/') + 1));
  const names = extrasOf(l).map((id) => [id, called(id)]);
  const pins = cleanPins(raw.pins);
  return {
    name: cleanName(raw.name) || 'Layout',
    line: toLine(l),
    names: Object.fromEntries(names),
    ...(pins && { pins }),
  };
}
const cleanSaved = (raw: unknown): Saved[] => {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((x: unknown) => {
    const shared = cleanShared(x);
    const id = isRecord(x) ? x.id : null;
    if (!shared || typeof id !== 'string' || isLayout(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ ...shared, id }];
  });
};

/** What is kept: the layout you are in, each built-in one as you left it, what the moved sections are called, and your own layouts. */
export type Kept = { at: string; own: Record<string, string>; names: Record<string, string>; saved: Saved[] };
export function toKept(raw: unknown): Kept | null {
  if (!isRecord(raw)) return null;
  const saved = cleanSaved(raw.saved);
  const at = isLayout(raw.at) || saved.some((s) => s.id === raw.at) ? (raw.at as string) : 'today';
  return { at, own: texts(raw.own), names: texts(raw.names), saved };
}
/** The layout you are in. One of your own that is gone gives Today. */
export function layoutOf({ at, own, saved }: Kept): Layout {
  const id = isLayout(at) ? at : 'today';
  return fromLine(saved.find((s) => s.id === at)?.line ?? own[id]) ?? preset(id);
}

/** What was set before panels could move. Those settings stay, so an older Sift still finds them. */
export type Old = { layout: unknown; under: unknown; widths: unknown };
export function fromOld({ layout, under, widths }: Old): Kept {
  // Stack walk is gone. It was Today with one more panel.
  const at = isLayout(layout) ? layout : 'today';
  const { list, brief } = isRecord(widths) ? widths : {};
  const wide = (place: Place, n: unknown) => within(place, typeof n === 'number' ? n : LIMITS[place].start);
  const size = { left: wide('left', list), middle: wide('middle', brief), right: wide('right', brief), bottom: null };
  const start = preset(at, size);
  const below = typeof under === 'string' && !under.startsWith('stack/') && !placeOf(start, under) ? under : null;
  return { at, own: { [at]: toLine(below ? move(start, below, 'bottom') : start) }, names: {}, saved: [] };
}
