import { api } from '../api';
import type { Mine, Taken } from '../market/store';
import { drop, keep, movingOf } from '../worlds/store';
import { isMoving, readTheme } from '../worlds/theme';
import { fromCodes, hasPicture, toCodes } from './code';
import { type Look, plainLook, type Saved, setOf } from './look';
import { addSet, cleanLooks, isFull, keepLooks, looksNow } from './store';

const FULL = 'You have as many looks as there can be. Remove one first.';
const inSet = (id: string) => looksNow().own.filter((l) => setOf(l) === id);

function read(text: string, name: string): Look[] {
  const looks = isMoving(text) ? Object.values(readTheme(text).theme?.looks ?? {}) : fromCodes(text);
  if (!looks?.length) throw new Error('This is not a theme that Sift can read');
  return looks.map((l) => ({ ...l, name }));
}
/** Its picture, or null for one without. Rust gives only the one that the theme names. */
async function pictureFor(text: string, folder = '') {
  const sha = readTheme(text).theme?.picture;
  return sha ? `data:image/webp;base64,${await api.marketPicture(folder, sha)}` : null;
}
/** A light and a dark one that came together count as one. One that can move is its whole file, until you change its colours. */
export function toMine(all: Saved[]): Mine {
  const { name } = all[0]!;
  const code = toCodes(all.map(plainLook));
  const moving = movingOf(all[0]!);
  const asItCame = moving && code === toCodes(read(moving.text, name));
  return { id: setOf(all[0]!), name, text: asItCame ? moving.text : code, more: all.some(hasPicture) };
}

/** Keeps one from the marketplace. What makes it move comes first, so that no theme is ever without it. */
export async function addTheme(name: string, text: string, folder?: string): Promise<Mine> {
  const looks = read(text, name);
  if (isFull(looks.length)) throw new Error(FULL);
  if (!isMoving(text)) return toMine(addSet(looks));
  const pair = crypto.randomUUID();
  await keep(pair, name, text, await pictureFor(text, folder));
  return toMine(addSet(looks, false, pair));
}
/** Puts a newer one in place of yours. With `copy`, the colours of yours stay under that name. */
export async function renewTheme(id: string, name: string, text: string, copy: string | null, folder?: string) {
  const looks = read(text, name);
  const mine = inSet(id);
  const more = (copy ? mine.length : 0) + looks.length - mine.length;
  if (more > 0 && isFull(more)) throw new Error(FULL);
  const moves = isMoving(text);
  const pair = mine.find((l) => l.pair)?.pair ?? (moves || looks.length > 1 ? crypto.randomUUID() : undefined);
  if (moves) await keep(pair!, name, text, await pictureFor(text, folder));
  else if (pair) await drop(pair);
  if (copy) addSet(mine.map((l) => ({ ...plainLook(l), name: copy })));
  // The half of the same hour stays the same one, so what you chose stays chosen.
  const next = looks.map((look): Saved => {
    const was = mine.find((l) => l.for === look.for);
    return { ...look, id: was?.id ?? `own-${crypto.randomUUID()}`, ...(pair && { pair }) };
  });
  const now = looksNow();
  const at = now.own.findIndex((l) => setOf(l) === id);
  const others = now.own.filter((l) => setOf(l) !== id);
  keepLooks(cleanLooks({ ...now, own: others.toSpliced(at, 0, ...next) }));
  return toMine(next);
}
/** Takes one of yours off this Mac, with its other half and what makes it move. */
export async function removeTheme({ id, name }: Pick<Mine, 'id' | 'name'>): Promise<Taken> {
  const looks = inSet(id);
  if (!looks.length) throw new Error(`${name} is already gone`);
  const back = looks[0]!.pair ? await drop(looks[0]!.pair) : null;
  const before = looksNow();
  const at = before.own.findIndex((l) => setOf(l) === id);
  const on = looks.filter((l) => before[l.for] === l.id);
  keepLooks(cleanLooks({ ...before, own: before.own.filter((l) => setOf(l) !== id) }));
  return {
    fell: on.length ? `Sift is in its own look when it is ${on.map((l) => l.for).join(' or ')}.` : undefined,
    undo: async () => {
      if (isFull(looks.length)) throw new Error(FULL);
      await back?.();
      const now = looksNow();
      const again = on.filter((l) => now[l.for] === cleanLooks(null)[l.for]).map((l) => [l.for, l.id]);
      keepLooks({ ...now, own: now.own.toSpliced(at, 0, ...looks), ...Object.fromEntries(again) });
      return toMine(looks);
    },
  };
}
