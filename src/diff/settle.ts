import { covered, isRow, type LineAt, lineOf, textOf } from '../reading-aids/rows';
import { draw, filesIn, firstOf, heldOf, nearest, standsFor, toPage, undrawnIn, wordsIn } from './held';
import { type Sizes, tallness } from './lines';

/** The line at the top of the view, and how far down it and the name of its file stand, in pixels. */
export type Place = { path: string; row: HTMLElement; line: LineAt | null; words: string; off: number; head: number };
type State = {
  /** Where you were when all was last in order. */
  place: Place | null;
  top: number;
  due: boolean;
  /** There are no files now, because those of a push are on their way. */
  empty: boolean;
  /** Files with new places, whose heights are still a guess. */
  fresh: Set<HTMLElement>;
  /** Files that are laid out in full, and may be left out once they are far from the view. */
  full: Set<HTMLElement>;
  sizes: Sizes;
  /** The frame in which more is drawn ahead. */
  ahead: number;
  watch: ResizeObserver;
  /** The one page around the code, where there is one. */
  page: Element | null;
};
const states = new WeakMap<HTMLElement, State>();

/** The first drawn line below the headers. Null at the very top, where nothing above can push it. */
export function placeIn(pane: HTMLElement): Place | null {
  if (pane.scrollTop <= 0) return null;
  const box = pane.getBoundingClientRect();
  const edge = box.top + covered(pane) - 2;
  const files = filesIn(pane);
  const first = firstOf(files, (at) => at.bottom > edge);
  if (first >= files.length) return null;
  // At the very end of a file no line of it may be left, so the first line of the next one is held.
  return rowIn(files[first]!, box, edge) ?? (files[first + 1] ? rowIn(files[first + 1]!, box, edge) : null);
}
function rowIn(file: HTMLElement, box: DOMRect, edge: number): Place | null {
  const held = heldOf(file);
  const all = file.querySelector('.code')?.children;
  if (!held || !all) return null;
  let lo = firstOf(all, (at) => at.top >= edge);
  while (lo < all.length && !isRow(all[lo]!)) lo++;
  const row = all[lo] as HTMLElement | undefined;
  const top = row?.getBoundingClientRect().top ?? box.bottom;
  if (!row || top >= box.bottom) return null;
  const head = (file.firstElementChild ?? file).getBoundingClientRect().top - box.top;
  return { path: held.path, row, line: lineOf(row, held.path), words: textOf(row), off: top - box.top, head };
}

/** Puts a line back where it stood, or the one that comes closest. When its file is folded, the name of the file stays. */
export function putBack(pane: HTMLElement, place: Place) {
  const { path, line, words } = place;
  if (!place.row.isConnected) {
    const file = filesIn(pane).find((f) => heldOf(f)?.path === path);
    if (!file) return;
    const { shown } = heldOf(file)!;
    // A removed line without a number is known by its words alone.
    const s = line ? nearest(shown, line, words) : shown.find((x) => words && wordsIn(x, 'old') === words);
    const row = s && toPage(file, s);
    if (row) place.row = row;
    else return move(pane, file.getBoundingClientRect().top - pane.getBoundingClientRect().top - place.head);
  }
  move(pane, place.row.getBoundingClientRect().top - pane.getBoundingClientRect().top - place.off);
}
function move(pane: HTMLElement, by: number) {
  if (Math.abs(by) >= 1) pane.scrollTop += by;
}

let pen: CanvasRenderingContext2D | null = null;
function sizesOf(code: HTMLElement): Sizes {
  const style = getComputedStyle(code);
  const { font, fontSize } = style;
  const text = parseFloat(fontSize);
  pen ??= document.createElement('canvas').getContext('2d');
  if (pen) pen.font = font;
  const end = parseFloat(style.getPropertyValue('--space-3')) || 0;
  return { side: code.clientWidth / 2 - 4 * text, end, letter: pen?.measureText('0').width || text * 0.6, text };
}
/** Gives the places that are not drawn the height their lines will have. */
function size(pane: HTMLElement, state: State) {
  const code = pane.querySelector<HTMLElement>('.f .code');
  if (!code) return;
  const now = sizesOf(code);
  const { sizes: old, fresh } = state;
  const same = old.side === now.side && old.end === now.end && old.letter === now.letter && old.text === now.text;
  state.sizes = now;
  const wide = { ...now, side: code.clientWidth - 4 * now.text };
  for (const f of same ? fresh : filesIn(pane))
    for (const e of undrawnIn(f)) e.style.height = `${tallness(standsFor(e), heldOf(f)?.wide ? wide : now)}px`;
  fresh.clear();
}

/** The files near the view are laid out. One that you read and left keeps its height, and costs nothing until you return. */
function layOut(pane: HTMLElement, { full }: State) {
  const box = pane.getBoundingClientRect();
  const all = filesIn(pane);
  const near: HTMLElement[] = [];
  // Only these are measured. In a PR with hundreds of files, asking each of them made every step of a scroll slow.
  for (let i = firstOf(all, (at) => at.bottom > box.top - pane.clientHeight); i < all.length; i++) {
    if (all[i]!.getBoundingClientRect().top >= box.bottom + pane.clientHeight) break;
    if (heldOf(all[i])) near.push(all[i]!);
  }
  const close = new Set(near);
  const left = [...full].filter((f) => !close.has(f)).map((f) => ({ f, high: f.clientHeight }));
  for (const f of near) {
    f.dataset.read = '';
    if (f.style.contentVisibility !== 'visible') f.style.contentVisibility = 'visible';
    full.add(f);
  }
  for (const { f, high } of left) {
    full.delete(f);
    if (!f.dataset.read) continue;
    f.style.containIntrinsicBlockSize = `auto ${high}px`;
    f.style.contentVisibility = 'auto';
  }
  return near;
}
/** The places without lines that are in view, and the closest one that you could soon scroll to. */
function nearPlaces(pane: HTMLElement, files: HTMLElement[]) {
  const box = pane.getBoundingClientRect();
  const all = files.flatMap(undrawnIn).map((e) => {
    const at = e.getBoundingClientRect();
    return { e, off: Math.max(box.top - at.bottom, at.top - box.bottom) };
  });
  const ahead = all.filter(({ off }) => off >= 0 && off < pane.clientHeight).sort((a, b) => a.off - b.off);
  return { inView: all.filter(({ off }) => off < 0).map(({ e }) => e), ahead: ahead[0]?.e };
}

/**
 * Draws the lines in view, while the line you look at stays where it is. Those near the view come after it, one place in
 * each frame, because all of them at once would make you wait at every jump.
 */
export function settle(pane: HTMLElement, more = false) {
  const state = states.get(pane);
  if (!state) return;
  state.due = false;
  // A layout can hide the code. It settles when it comes back, because that changes its size.
  if (!pane.clientHeight) return;
  const waited = state.empty;
  state.empty = !filesIn(pane).some(heldOf);
  if (state.empty) return;
  const end = pane.scrollHeight - pane.clientHeight;
  // Code that got shorter moves the view too, but that was not you.
  const cut = state.top > end && pane.scrollTop >= end - 1;
  let place = waited || cut || Math.abs(pane.scrollTop - state.top) < 1 ? state.place : placeIn(pane);
  // Drawing changes heights, which can bring more into view. It ends soon, and never goes round.
  for (let left = 8; left; left--) {
    size(pane, state);
    const files = layOut(pane, state);
    if (place) putBack(pane, place);
    const { inView, ahead } = nearPlaces(pane, files);
    if (!inView.length && ahead && !more) {
      cancelAnimationFrame(state.ahead);
      state.ahead = requestAnimationFrame(() => settle(pane, true));
    }
    if (!inView.length && !(ahead && more)) break;
    draw(inView.length ? inView : [ahead!]);
    if (!inView.length) more = false;
    if (place) putBack(pane, place);
    else place = placeIn(pane);
  }
  state.place = pane.scrollTop > 0 ? (place ?? placeIn(pane)) : null;
  state.top = pane.scrollTop;
  state.due = false;
}

/** Before anything is painted, but after React is done with everything it is drawing. */
function soon(pane: HTMLElement) {
  const state = states.get(pane);
  if (!state || state.due) return;
  state.due = true;
  queueMicrotask(() => {
    if (state.due) settle(pane);
  });
}
/** Keeps the diff in this column in order from now on. */
function start(pane: HTMLElement): State {
  let next = 0;
  // Sizes are told before the page is painted, so the line is put back unseen. Drawing here would change sizes again,
  // which the browser reports as an error, so that waits for the next frame.
  const watch = new ResizeObserver(() => {
    const { place, top } = state;
    if (place?.row.isConnected && pane.clientHeight && Math.abs(pane.scrollTop - top) < 1) {
      putBack(pane, place);
      state.top = pane.scrollTop;
    }
    cancelAnimationFrame(next);
    next = requestAnimationFrame(() => settle(pane));
  });
  pane.addEventListener('scroll', () => settle(pane), { passive: true });
  // Sift keeps the place itself, and two that correct the same shift would go too far.
  pane.style.overflowAnchor = 'none';
  const sizes = { side: 0, end: 0, letter: 0, text: 0 };
  const state: State = {
    place: null,
    top: 0,
    due: false,
    empty: false,
    fresh: new Set(),
    full: new Set(),
    sizes,
    ahead: 0,
    watch,
    page: null,
  };
  states.set(pane, state);
  watch.observe(pane);
  return state;
}
/** A file was drawn with other lines than before. */
export function changed(file: HTMLElement) {
  const pane = file.closest<HTMLElement>('.scroll');
  if (!pane) return;
  const state = states.get(pane) ?? start(pane);
  state.fresh.add(file);
  state.full.add(file);
  file.style.contentVisibility = 'visible';
  soon(pane);
}
/** A file came into the diff. The answer is what to do when it goes. */
export function follow(file: HTMLElement) {
  const pane = file.closest<HTMLElement>('.scroll');
  const state = pane && (states.get(pane) ?? start(pane));
  state?.watch.observe(file);
  // On the one page, what the PR is about stands above the code, and pushes it when that gets longer or shorter.
  const page = file.closest('.onepage');
  if (page && state && state.page !== page) {
    if (state.page) state.watch.unobserve(state.page);
    state.page = page;
    state.watch.observe(page);
  }
  return () => {
    state?.watch.unobserve(file);
    state?.fresh.delete(file);
    state?.full.delete(file);
    if (pane) soon(pane);
  };
}
/** Another PR takes the place of this one, or you opened lines right here. The view stays, whatever line comes into it. */
export function letGo(inside: HTMLElement | null) {
  const pane = inside?.closest<HTMLElement>('.scroll');
  const state = pane && states.get(pane);
  if (state) state.place = null;
}
