import { cleanLook, type Look, type Pet, STARTERS } from './look';

/**
 * From more than this many on, the page of the pet says what they cost, and each rests longer between two small moves.
 * Nothing stops you from having more.
 */
export const MANY = 4;

/** The numbers of the pets that came along, without any that is gone. The same pet can be there twice. */
export const cleanAlong = (raw: unknown, pets: readonly Pet[]): number[] =>
  (Array.isArray(raw) ? raw : []).filter((id) => pets.some((p) => p.id === id));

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
  const more = (Array.isArray(others) ? others : []).flatMap((raw, i) => {
    const look = cleanLook(raw);
    return look ? [{ raw, look, at: i + 1 }] : [];
  });
  return [shown(first, cleanLook(first) ?? STARTERS[0]!, 0), ...more.map((m) => shown(m.raw, m.look, m.at))];
}
