import { filesIn, heldOf, nearest, numberIn, onPage, partOf, toPage, wordsIn } from '../diff/held';
import type { Shown } from '../diff/lines';
import type { Pr } from '../model';

/** A line of the diff, by its number on the new side, or on the old side when it is gone from the new one. */
export type LineAt = { path: string; n: number; side: 'new' | 'old' };

export const isRow = (e: Element | null): e is HTMLElement => e instanceof HTMLElement && e.classList.contains('l2');
/** What stays on top of the code while it scrolls: the header, the chart and the name of the file. */
export const covered = (pane: HTMLElement) =>
  ['.dh', '.mapbar', '.fh'].reduce((sum, c) => sum + (pane.querySelector<HTMLElement>(c)?.offsetHeight ?? 0), 0);

export const allRows = (pane: HTMLElement) => [...pane.querySelectorAll<HTMLElement>('.l2')];

export function lineOf(row: HTMLElement, path: string): LineAt | null {
  const { now, was } = row.dataset;
  if (!now && !was) return null;
  return now ? { path, n: Number(now), side: 'new' } : { path, n: Number(was), side: 'old' };
}
export const pathOf = (row: HTMLElement, pr: Pr) => pr.files?.[Number(row.closest('.f')?.id.slice(1))]?.path ?? '';

const fileOf = (pr: Pr, path: string) => document.getElementById(`f${pr.files?.findIndex((f) => f.path === path)}`);
/** The row of a line. One that is not drawn yet is drawn, unless `drawn` asks only for what is on the page. */
export function rowAt(pr: Pr, line: LineAt, drawn = false): HTMLElement | null {
  const file = fileOf(pr, line.path);
  const s = heldOf(file)?.shown.find((x) => numberIn(x, line.side) === line.n);
  return file && s ? (drawn ? onPage : toPage)(file, s) : null;
}
/** The row to show when the line itself is not there. */
export function closest(pr: Pr, line: LineAt, text: string): HTMLElement | null {
  const file = fileOf(pr, line.path);
  const s = file && nearest(heldOf(file)?.shown ?? [], line, text);
  return s ? toPage(file, s) : null;
}
/** The first row of a file from this place in its patch on. */
export function rowFrom(file: Element, at: number): HTMLElement | null {
  const lines = heldOf(file)?.shown ?? [];
  const from = Number(at.toFixed(4));
  const atOf = ({ row }: Shown) => ('gap' in row ? -1 : Number(row.at.toFixed(4)));
  // Lines that belong together can stand in another order than in the patch, so the very line comes first.
  const has = ({ row }: Shown) =>
    !('gap' in row) && [row.left, row.right].some((l) => l && Number(l.at.toFixed(4)) === from);
  const s = lines.find((x) => atOf(x) === from) ?? lines.find(has) ?? lines.find((x) => atOf(x) >= from);
  return s ? (partOf(file, s) ?? toPage(file, s)) : null;
}

/** Where a row is among all lines of its file, drawn or not. */
function among(row: HTMLElement) {
  const file = row.closest<HTMLElement>('.f');
  const all = heldOf(file)?.shown ?? [];
  return { file, all, at: all.findIndex((s) => s.key === row.dataset.row) };
}
/** The row above or below, in the next file when this one ends. */
export function beside(pane: HTMLElement, row: HTMLElement, by: 1 | -1): HTMLElement | null {
  const { file, all, at } = among(row);
  if (!file || at < 0) return null;
  const files = filesIn(pane);
  let lines = all;
  for (let [f, i] = [files.indexOf(file), at + by]; files[f]; i += by) {
    const s = lines[i];
    if (s && !('gap' in s.row)) return toPage(files[f]!, s);
    if (s) continue;
    f += by;
    lines = heldOf(files[f])?.shown ?? [];
    i = by > 0 ? -1 : lines.length;
  }
  return null;
}

/** What a row says: on the new side, or on the old one when the line is gone. */
export const textOf = (row: HTMLElement, side: LineAt['side'] = row.dataset.now ? 'new' : 'old') =>
  row.children[side === 'new' ? 3 : 1]?.textContent?.trim() ?? '';

/** The nearest line with words above or below, unless lines are hidden in between. */
export function neighbour(row: HTMLElement, by: 1 | -1): string {
  const { all, at } = among(row);
  for (let i = at + by; at >= 0 && all[i] && !('gap' in all[i]!.row); i += by) {
    const words = wordsIn(all[i]!, 'new');
    if (words) return words;
  }
  return '';
}

/** The row a place to read stands on. Its note is above the line, and a comment is below. */
export function rowOfStop(id: string): HTMLElement | null {
  let e = document.getElementById(id);
  if (!e?.closest('#diff')) return null;
  const way = e.classList.contains('why2') ? 'nextElementSibling' : 'previousElementSibling';
  while (e && !isRow(e)) e = e[way] as HTMLElement | null;
  return e;
}

export function inView(row: HTMLElement, pane: HTMLElement) {
  const [r, p] = [row.getBoundingClientRect(), pane.getBoundingClientRect()];
  return r.top >= p.top + covered(pane) - 2 && r.bottom <= p.bottom;
}
/** The first line you can see. Only the file it is in is looked through, because the others may not be laid out. */
export function firstInView(pane: HTMLElement): HTMLElement | null {
  const top = pane.getBoundingClientRect().top + covered(pane) - 2;
  const below = [...pane.querySelectorAll<HTMLElement>('.f')].filter((f) => f.getBoundingClientRect().bottom > top);
  for (const f of below.slice(0, 20)) {
    const row = allRows(f).find((r) => r.getBoundingClientRect().top >= top);
    if (row) return row;
  }
  return null;
}
