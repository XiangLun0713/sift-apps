import { cleanLook, type Look, type Pet, STARTERS } from './look';

/** Beside the first one. Rust and the page on the desktop take no more either. */
export const MOST_OTHERS = 3;

/** The numbers of the pets that came along, without any that is gone. The same pet can be there twice. */
export const cleanAlong = (raw: unknown, pets: readonly Pet[]): number[] =>
  (Array.isArray(raw) ? raw : []).filter((id) => pets.some((p) => p.id === id)).slice(0, MOST_OTHERS);

/** One pet on the desktop. `id` stays the same when another one becomes the first. */
export type Shown = { id: string; look: Look };
/** All pets on the desktop, the first one first. Every look is checked again here. */
export function company(first: unknown, others: unknown): [Shown, ...Shown[]] {
  const count = new Map<number, number>();
  const shown = (raw: unknown, look: Look): Shown => {
    const id = Number((raw as { id?: unknown } | null)?.id) || 0;
    const n = (count.get(id) ?? 0) + 1;
    count.set(id, n);
    return { id: `${id}-${n}`, look };
  };
  const more = (Array.isArray(others) ? others : []).slice(0, MOST_OTHERS).flatMap((raw) => {
    const look = cleanLook(raw);
    return look ? [{ raw, look }] : [];
  });
  return [shown(first, cleanLook(first) ?? STARTERS[0]!), ...more.map((m) => shown(m.raw, m.look))];
}
