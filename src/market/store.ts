import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { read } from '../settings';
import { idOf, type Item } from './item';
import type { Kind } from './kinds';

/** One of yours, of a kind that the marketplace has. `text` is all of it, as it would be given away. */
export type Mine = { id: string; name: string; text: string };
/**
 * What a feature lets the marketplace do with things of its kind. Each checks what it is given as it checks what you
 * paste, and nothing it adds is on or chosen. Each gives back what was kept.
 */
export type Shelf = {
  yours: Mine[];
  /** Names that are in use, also by what comes with Sift. */
  taken: string[];
  /** The page or sheet where you turn it on or choose it. */
  go(): void;
  add(name: string, text: string): Promise<Mine>;
  /** Puts a newer one in place of `mine`. With `copy`, yours stays under that name. */
  replace(mine: Mine, text: string, copy: string | null): Promise<Mine>;
};
/** Where one of yours came from. The two signs are of the text in the marketplace then, and of what was kept. */
type From = { item: string; theirs: string; mine: string };

const KEY = 'market';
const heard = new Set<() => void>();
const shelves = new Map<Kind, Shelf>();
let items: Item[] = [];
/** What the page shows. Kept here, so that other pages can open it where they like. */
export type View = { kind: Kind | 'all'; words: string; picked: string | null; send: boolean };
let view: View = { kind: 'all', words: '', picked: null, send: false };
let count = 0;
const tell = () => {
  count++;
  for (const f of heard) f();
};
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
/** Draws again when something of yours, or of the marketplace, is another. */
export const useStore = () => useSyncExternalStore(subscribe, () => count);

/** Tells two texts apart. Nobody relies on it for safety. */
export function sign(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length}`;
}

const at = (kind: Kind, id: string) => `${kind}/${id}`;
const isFrom = (x: unknown): x is From =>
  !!x && typeof x === 'object' && ['item', 'theirs', 'mine'].every((k) => typeof (x as never)[k] === 'string');
function kept(): Record<string, From> {
  const all = read<unknown>(KEY, {});
  return Object.fromEntries(Object.entries(all && typeof all === 'object' ? all : {}).filter(([, f]) => isFrom(f)));
}
const keep = (all: Record<string, From>) => {
  localStorage.setItem(`sift.${KEY}`, JSON.stringify(all));
  tell();
};
export const cameFrom = (kind: Kind, mine: Mine, item: Item) =>
  keep({ ...kept(), [at(kind, mine.id)]: { item: idOf(item), theirs: sign(item.text), mine: sign(mine.text) } });
/** For a new one of your own that gets the name or the number of one you removed. */
export function isOwn(kind: Kind, id: string | number) {
  const { [at(kind, String(id))]: was, ...rest } = kept();
  if (was) keep(rest);
}
export const hasAny = () => Object.keys(kept()).length > 0;

export const itemsNow = () => items;
export function setItems(all: Item[]) {
  items = all;
  tell();
}
export const viewNow = () => view;
export function setView(next: Partial<View>) {
  view = { ...view, ...next };
  tell();
}
export const shelfOf = (kind: Kind) => shelves.get(kind);

/** Called by the feature that has things of this kind. The marketplace knows none of them. */
export function useShelf(kind: Kind, shelf: Shelf) {
  const { yours } = shelf;
  const taken = shelf.taken.join('\n');
  const latest = useRef(shelf);
  latest.current = shelf;
  useLayoutEffect(() => {
    shelves.set(kind, {
      yours,
      taken: taken.split('\n'),
      go: () => latest.current.go(),
      add: (...all) => latest.current.add(...all),
      replace: (...all) => latest.current.replace(...all),
    });
    tell();
  }, [kind, yours, taken]);
}

/** How an item stands with you. `newer` means that the marketplace has another one than you took. */
export type Stands = { mine: Mine; newer: boolean; changed: boolean };
export function standing(item: Item): Stands | null {
  const id = idOf(item);
  const from = kept();
  for (const mine of shelfOf(item.kind)?.yours ?? []) {
    const was = from[at(item.kind, mine.id)];
    if (was?.item === id) return { mine, newer: was.theirs !== sign(item.text), changed: was.mine !== sign(mine.text) };
  }
  return null;
}
/** Whether one of yours came from the marketplace, and the item when there is a newer one. */
export function useOrigin(kind: Kind, id: string | number): { newer: Item | null } | null {
  useStore();
  const was = kept()[at(kind, String(id))];
  if (!was) return null;
  const item = items.find((i) => idOf(i) === was.item);
  return { newer: item && was.theirs !== sign(item.text) ? item : null };
}

/** This name, or one like it that is free. */
export function freeName(name: string, taken: string[], longest: number): string {
  const has = new Set(taken.map((t) => t.toLowerCase()));
  for (let n = 1; ; n++) {
    const more = n > 1 ? ` ${n}` : '';
    const next = name.slice(0, longest - more.length).trimEnd() + more;
    if (!has.has(next.toLowerCase())) return next;
  }
}
