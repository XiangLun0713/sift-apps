import type { Pr } from '../model';

/** A line of the diff, by its number on the new side, or on the old side when it is gone from the new one. */
export type LineAt = { path: string; n: number; side: 'new' | 'old' };

const isRow = (e: Element | null): e is HTMLElement => e instanceof HTMLElement && e.classList.contains('l2');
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

const fileRows = (pr: Pr, path: string) => {
  const file = document.getElementById(`f${pr.files?.findIndex((f) => f.path === path)}`);
  return file ? allRows(file) : [];
};
const numberOf = (row: HTMLElement, side: LineAt['side']) => Number(row.dataset[side === 'new' ? 'now' : 'was'] ?? 0);
export const rowAt = (pr: Pr, line: LineAt) =>
  fileRows(pr, line.path).find((r) => numberOf(r, line.side) === line.n) ?? null;
/** The row to show when the line itself is not there: one with the same words, or else the nearest. */
export function closest(pr: Pr, line: LineAt, text: string): HTMLElement | null {
  const all = fileRows(pr, line.path);
  const same = all.filter((r) => text && textOf(r, line.side) === text);
  const far = (r: HTMLElement) => Math.abs((numberOf(r, line.side) || numberOf(r, 'new')) - line.n);
  return (same.length ? same : all).sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** What a row says: on the new side, or on the old one when the line is gone. */
export const textOf = (row: HTMLElement, side: LineAt['side'] = row.dataset.now ? 'new' : 'old') =>
  row.children[side === 'new' ? 3 : 1]?.textContent?.trim() ?? '';

/** The nearest line with words above or below, unless lines are hidden in between. */
export function neighbour(row: HTMLElement, way: 'previousElementSibling' | 'nextElementSibling'): string {
  for (let e = row[way]; e && !e.classList.contains('hr'); e = e[way])
    if (isRow(e) && e.dataset.now && textOf(e)) return textOf(e);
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
