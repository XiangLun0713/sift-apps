import { cleanLook, type Look, type Pet, STARTERS } from './look';
import most from './most.json' with { type: 'json' };

/** How many can be out together. `most.json` is the only place for it: Rust and workspaces read the same file. */
export const MOST_PETS = most.pets;
/** Beside the first one. */
export const MOST_OTHERS = MOST_PETS - 1;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n: number) => WORDS[n] ?? String(n);

/** The numbers of the pets that came along, without any that is gone. The same pet can be there twice. */
export const cleanAlong = (raw: unknown, pets: readonly Pet[]): number[] =>
  (Array.isArray(raw) ? raw : []).filter((id) => pets.some((p) => p.id === id)).slice(0, MOST_OTHERS);

/** One pet on the desktop. `id` stays the same when another one becomes the first, and `at` is its place in the row. */
export type Shown = { id: string; look: Look; at: number };
/** All pets on the desktop, the first one first. Every look is checked again here. */
export function company(first: unknown, others: unknown): [Shown, ...Shown[]] {
  const count = new Map<number, number>();
  const shown = (raw: unknown, look: Look, at: number): Shown => {
    const id = Number((raw as { id?: unknown } | null)?.id) || 0;
    const n = (count.get(id) ?? 0) + 1;
    count.set(id, n);
    return { id: `${id}-${n}`, look, at };
  };
  const more = (Array.isArray(others) ? others : []).slice(0, MOST_OTHERS).flatMap((raw, i) => {
    const look = cleanLook(raw);
    return look ? [{ raw, look, at: i + 1 }] : [];
  });
  return [shown(first, cleanLook(first) ?? STARTERS[0]!, 0), ...more.map((m) => shown(m.raw, m.look, m.at))];
}
