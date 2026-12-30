import { known } from '../allowed/repos';
import type { Focus } from '../focus';
import { isPage, isRow } from '../shell/slots';
import {
  isLayout,
  type Kept,
  type Layout,
  layoutOf,
  move,
  type Place,
  placeOf,
  PLACES,
  toBrief,
  toLine,
} from './layouts';

/** How you left a repository: the layout you were in, and the line of each one you changed there. */
export type Left = { at: string; own: Record<string, string> };
/** What Sift remembers beside your usual layout, by `owner/name`. The one you changed last stands last. */
export type Memory = {
  on: boolean;
  /** The repository whose layout is on screen. It is kept, so that a restart moves nothing. */
  at: string | null;
  left: Record<string, Left>;
  /** The layout a first visit starts with, for `owner/name` or for all of an owner. */
  first: Record<string, string>;
};
export const MOST = 100;
const NOTHING: Memory = { on: true, at: null, left: {}, first: {} };

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isRepo = (x: unknown): x is string => typeof x === 'string' && /^[^/\s]+\/[^/\s]+$/.test(x);
const texts = (x: unknown) =>
  Object.fromEntries(
    Object.entries(isRecord(x) ? x : {}).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
/** What cannot be read is left out. */
export function toMemory(raw: unknown): Memory {
  if (!isRecord(raw)) return NOTHING;
  const left = Object.entries(isRecord(raw.left) ? raw.left : {}).flatMap(([repo, l]) =>
    isRepo(repo) && isRecord(l) && typeof l.at === 'string' ? [[repo, { at: l.at, own: texts(l.own) }] as const] : [],
  );
  return {
    on: raw.on !== false,
    at: isRepo(raw.at) ? raw.at : null,
    left: Object.fromEntries(left.slice(-MOST)),
    first: texts(raw.first),
  };
}

/** Keeps how you left a repository. Over the most, the one you have not changed for the longest time goes. */
export function leave(m: Memory, repo: string, how: Left): Memory {
  const { [repo]: _, ...rest } = m.left;
  return { ...m, left: Object.fromEntries([...Object.entries(rest), [repo, how] as const].slice(-MOST)) };
}
export function forget(m: Memory, repo: string): Memory {
  const { [repo]: _, ...left } = m.left;
  return { ...m, left };
}
/** The layout a first visit starts with. An empty id takes the rule away. */
export function startWith(m: Memory, who: string, id: string): Memory {
  const { [who]: _, ...first } = m.first;
  return { ...m, first: id ? { ...first, [who]: id } : first };
}

const isThere = (kept: Kept, id: string | undefined) => !!id && (isLayout(id) || kept.saved.some((s) => s.id === id));
/** The rule for a first visit: that of the repository, or else that of its owner. */
const firstOf = (kept: Kept, { first }: Memory, repo: string) =>
  [first[repo], first[repo.slice(0, repo.indexOf('/'))]].find((id) => isThere(kept, id));
/** Whether a repository has something of its own: you left it that way, or gave it a first layout. */
export const hasOwn = (kept: Kept, m: Memory, repo: string | null): repo is string =>
  !!repo && (Object.hasOwn(m.left, repo) || !!firstOf(kept, m, repo));

/** Everything you keep, as one repository sees it: its own changes over your usual ones. */
export function seenFrom(kept: Kept, m: Memory, repo: string | null): Kept {
  if (!hasOwn(kept, m, repo)) return kept;
  const { at, own }: Left = m.left[repo] ?? { at: firstOf(kept, m, repo)!, own: {} };
  return {
    ...kept,
    // A layout that was removed gives Today.
    at: isThere(kept, at) ? at : 'today',
    own: { ...kept.own, ...own },
    saved: kept.saved.map((s) => (Object.hasOwn(own, s.id) ? { ...s, line: own[s.id]! } : s)),
  };
}

/**
 * The list belongs to no repository. So a layout that comes back leaves it where it is, as wide as it is. The code goes
 * along when it shares a place with the list, because the list then has the room that is left.
 */
export function withList(l: Layout, usual: Layout): Layout {
  const home = placeOf(usual, 'list')!;
  const fixed: string[] = usual[home].filter((id) => id === 'list' || id === 'code');
  // Beside the list the code would change how wide the list is, so then it goes where it usually is.
  const away = !fixed.includes('code') && l[home].includes('code');
  const rest = (p: Place) => l[p].filter((id) => !fixed.includes(id) && !(away && id === 'code'));
  const next = { ...l, left: rest('left'), middle: rest('middle'), right: rest('right'), bottom: rest('bottom') };
  if (away) next[placeOf(usual, 'code')!].unshift('code');
  for (const id of fixed) {
    const before = usual[home].slice(0, usual[home].indexOf(id));
    next[home].splice(next[home].findLastIndex((x) => before.includes(x)) + 1, 0, id);
  }
  return {
    ...next,
    way: home === 'middle' ? usual.way : l.way,
    folded: PLACES.filter((p) => (p === home ? usual : l).folded.includes(p)),
    size: { ...l.size, [home]: usual.size[home] },
  };
}

/** The layout of a repository, with the list where it always is. */
export function layoutFor(kept: Kept, m: Memory, repo: string | null): Layout {
  const usual = layoutOf(kept);
  if (!hasOwn(kept, m, repo)) return usual;
  const seen = seenFrom(kept, m, repo);
  const own = layoutOf(seen);
  // A built-in layout that nobody has changed has no widths of its own, so yours go along.
  const plain = isLayout(seen.at) && !Object.hasOwn(seen.own, seen.at);
  return withList(plain ? { ...own, size: usual.size } : own, usual);
}

/** Gives a layout as the window shows it. A narrow one has some panels in other places. */
export type Draw = (l: Layout) => Layout;
/** The places that must be open before you can see a panel. The bottom stands under the code. */
const needs = (l: Layout, id: string): Place[] => {
  const place = placeOf(l, id) ?? placeOf(l, 'brief')!;
  return place === 'bottom' ? [place, placeOf(l, 'code')!] : [place];
};
/** Opens what a panel needs, and brings it back when you had hidden it. */
export function bring(l: Layout, id: string, draw: Draw): Layout {
  const next = l.hidden.includes(id) ? toBrief(l, id) : l;
  const seen = draw(next);
  const shut = needs(seen, id).filter((p) => seen.folded.includes(p) && next.folded.includes(p));
  return shut.length ? { ...next, folded: next.folded.filter((p) => !shut.includes(p)) } : next;
}
/** The panels that Sift brought to the front, without those in a place that you fold now. */
export const withoutPlace = (l: Layout, ids: string[], place: Place, draw: Draw) =>
  ids.filter((id) => !needs(draw(l), id).includes(place));

/** Where a panel can stand. Null when you hid it. */
export type Stand = Place | 'brief';
export const standsAt = (l: Layout, id: string): Stand | null =>
  placeOf(l, id) ?? (l.hidden.includes(id) ? null : 'brief');
const standing = (l: Layout, id: string, to: Stand) =>
  standsAt(l, id) === to ? l : to === 'brief' ? toBrief(l, id) : move(l, id, to);
/** The layout with this id as it stands now, and you in it. */
export const keptAs = (kept: Kept, at: string, l: Layout): Kept =>
  isLayout(at)
    ? { ...kept, at, own: { ...kept.own, [at]: toLine(l) } }
    : { ...kept, at, saved: kept.saved.map((s) => (s.id === at ? { ...s, line: toLine(l) } : s)) };
/**
 * Has a panel stand somewhere, said from the settings and not from a PR. In one repository it changes only that one.
 * Without one it is the usual layout, and with it every repository that remembers a layout but those in `not`, or it
 * would not move where you look next.
 */
export function standIn(kept: Kept, m: Memory, id: string, to: Stand, repo: string | null, not: string[]) {
  const inOne = (all: Memory, name: string) => {
    const { at } = seenFrom(kept, all, name);
    const line = toLine(standing(layoutFor(kept, all, name), id, to));
    return leave(all, name, { at, own: { ...all.left[name]?.own, [at]: line } });
  };
  if (repo) return { kept, memory: inOne(m, repo) };
  const memory = Object.keys(m.left)
    .filter((name) => !known(not, name))
    .reduce(inOne, m);
  return { kept: keptAs(kept, kept.at, standing(layoutOf(kept), id, to)), memory };
}

type At = {
  selected: string | null;
  /** The PR you went into. */
  entered: string | null;
  running: Focus | null;
};
/**
 * Whether you are in a PR or a stack, and not only passing it in the list: you went on with an arrow, pressed something
 * in it, or are in focus mode.
 */
export const isInside = ({ selected, entered, running }: At) =>
  !!selected && !isPage(selected) && !isRow(selected) && (!!running || entered === selected);

export const sameLine = (a: Layout, b: Layout) => toLine(a) === toLine(b);
