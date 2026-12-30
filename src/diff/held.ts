import { flushSync } from 'react-dom';
import type { LineAt } from '../reading-aids/rows';
import type { Shown } from './lines';

/**
 * What a file of the diff knows of its lines, by its element. Far from the view only the place of a line is on the
 * page, so whoever looks for one asks here and never only the page.
 */
export type Held = {
  path: string;
  shown: Shown[];
  /** Its lines have the whole width, because the other side is empty. */
  wide: boolean;
  draw(keys: string[]): void;
  open(lines: Shown[]): void;
  /** Shows the lines instead of the page. Null when they already show. */
  lines: (() => void) | null;
};
const files = new WeakMap<Element, Held>();
export const hold = (file: Element, held: Held) => void files.set(file, held);
export const heldOf = (file: Element | null | undefined) => (file ? files.get(file) : undefined);

/** Stands where lines are not drawn. Its height is close to theirs. */
export const UNDRAWN = 'undrawn';
/** One line that stands for code you have not opened. */
export const CLOSED = 'closedcode';
/** A part of a document that is shown as a page, and what stands for all lines of it. */
export const PARTS = 'mdp';
export const WHOLE = 'mdwhole';
/** The part of the page that a line is in, if it shows. */
export const partOf = (file: Element, s: Shown) => file.querySelector<HTMLElement>(`.${PARTS}[data-rows~="${s.key}"]`);
export const isClosed = (e: Element) => e.classList.contains(CLOSED);
export const filesIn = (pane: ParentNode) => [...pane.querySelectorAll<HTMLElement>('.f')];
export const undrawnIn = (e: ParentNode) => [...e.querySelectorAll<HTMLElement>(`.${UNDRAWN}`)];
/**
 * The first element from which on this is true, or how many there are. They must stand one below the other, so that half
 * of them can be left out at each look: a PR can have hundreds of files, and this runs at every step of a scroll.
 */
export function firstOf(all: ArrayLike<Element>, is: (at: DOMRect) => boolean): number {
  let [lo, hi] = [0, all.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (is(all[mid]!.getBoundingClientRect())) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
export const isUndrawn = (e: Element) => e.classList.contains(UNDRAWN);
/** The lines whose place an element keeps. */
export const standsFor = (e: HTMLElement): Shown[] =>
  heldOf(e.closest('.f'))?.shown.slice(Number(e.dataset.from), Number(e.dataset.to)) ?? [];

/** Draws these places now, all in one go. Not for use while React draws. */
export function draw(places: HTMLElement[]) {
  const by = Map.groupBy(places, (e) => e.closest('.f'));
  flushSync(() => {
    for (const [file, all] of by) heldOf(file)?.draw(all.flatMap((e) => standsFor(e).map((s) => s.key)));
  });
}

export function numberIn({ row }: Shown, side: LineAt['side']): number {
  if ('gap' in row) return 0;
  return (side === 'new' ? row.right?.new : row.left?.type === '-' ? row.left.old : 0) ?? 0;
}
/** The words of a line, as `textOf` gives them for one on the page. */
export const wordsIn = ({ row }: Shown, side: LineAt['side']) =>
  'gap' in row ? '' : ((side === 'new' ? row.right : row.left)?.text.trim() ?? '');

/** The line to show when the one you want is not there: one with the same words, or else the nearest. */
export function nearest(shown: Shown[], line: LineAt, words: string): Shown | undefined {
  const all = shown.filter((s) => numberIn(s, 'new') || numberIn(s, 'old'));
  const same = all.filter((s) => words && wordsIn(s, line.side) === words);
  const far = (s: Shown) => Math.abs((numberIn(s, line.side) || numberIn(s, 'new')) - line.n);
  return (same.length ? same : all).reduce<Shown | undefined>((a, b) => (a && far(a) <= far(b) ? a : b), undefined);
}

/** The element of a line, if it is drawn. */
export const onPage = (file: Element, s: Shown) => file.querySelector<HTMLElement>(`.l2[data-row="${s.key}"]`);
/** Opens the closed code that one of these lines is in, all in one go. Not for use while React draws. */
function openAt(within: ParentNode, is: (s: Shown) => boolean) {
  const place = [...within.querySelectorAll<HTMLElement>(`.${CLOSED}`)].find((e) => standsFor(e).some(is));
  if (place) flushSync(() => heldOf(place.closest('.f'))?.open(standsFor(place)));
}
/** The element of a line, opened and drawn first when it is not there. */
export function toPage(file: Element, s: Shown): HTMLElement | null {
  const there = onPage(file, s);
  if (there) return there;
  // A very line is wanted, and a page has none.
  const lines = heldOf(file)?.lines;
  if (lines) flushSync(lines);
  const now = lines && onPage(file, s);
  if (now) return now;
  openAt(file, (x) => x.key === s.key);
  const place = undrawnIn(file).find((e) => standsFor(e).some((x) => x.key === s.key));
  if (place) draw([place]);
  return onPage(file, s);
}

/** Every stop on the page or in a place that is not drawn, from top to bottom. */
export const stopIds = () =>
  [...document.querySelectorAll<HTMLElement>(`#brief .card, #diff [data-stop], #diff .hs, #diff .${UNDRAWN}`)].flatMap(
    (e) => (isUndrawn(e) ? standsFor(e).flatMap((s) => s.id ?? []) : e.id),
  );
/** The element with this id, drawn first when it is a change further down. */
export function placeOf(id: string): HTMLElement | null {
  const there = document.getElementById(id);
  if (there || !id) return there;
  const place = undrawnIn(document).find((e) => standsFor(e).some((s) => s.id === id));
  if (place) draw([place]);
  return document.getElementById(id);
}
