import { folderOf } from '../market/item';
import { freeName, fromOf, keepFrom, oldFrom, sign } from '../market/store';
import { everySpace, load, store } from '../spaces/kept';
import { BUILT } from '../themes/built';
import { toCodes } from '../themes/code';
import { LONGEST_NAME, type Look, plainLook, type Saved, setOf } from '../themes/look';
import { addSet, chooseLook, chooseTheme, keepLooks, looksNow, wholeOf } from '../themes/store';
import { type Kept, pairOf } from './kept';
import type { World } from './theme';

type Old = Kept & { theme: World };
/** The still one of the same name, when you took it from the marketplace too and never changed it. */
function stillOne(folder: string): Saved[] {
  const all = looksNow().own;
  const has = all.find((l) => fromOf('themes', setOf(l))?.item === `themes/${folder}`);
  const whole = has ? wholeOf(has) : [];
  return has && fromOf('themes', setOf(has))?.mine === sign(toCodes(whole.map(plainLook))) ? whole : [];
}
/** Gives one of them its place among your looks. */
function join({ name, text, theme, ...kept }: Old) {
  const pair = pairOf({ name, text, ...kept });
  const from = oldFrom(`moving/${kept.id}`);
  const still = stillOne(from?.item.split('/')[1] ?? folderOf(name));
  const has = (hour: string) => still.some((l) => l.for === hour);
  const { own, ...chosen } = looksNow();
  const looks = Object.values(theme.looks).filter((l: Look) => !has(l.for));
  const taken = [...BUILT, ...own].map((l) => l.name);
  const called = still[0]?.name ?? freeName(name, taken, LONGEST_NAME);
  if (still.length) keepLooks({ ...chosen, own: own.map((l) => (still.includes(l) ? { ...l, pair } : l)) });
  if (looks.length)
    addSet(
      looks.map((l) => ({ ...l, name: called })),
      false,
      pair,
    );
  if (from) keepFrom('themes', pair, { ...from, item: from.item.replace('moving/', 'themes/') });
}

/**
 * In Sift 1.3 the themes that move had a list of their own, and one of them covered your look. Each gets its place among
 * your looks here, and the one that was on is the look you use, in every workspace, because it covered all of them.
 */
export function joinOld(all: Old[], worn: string | null) {
  const isThere = (k: Kept) => looksNow().own.some((l) => l.pair === pairOf(k));
  for (const k of all) {
    if (isThere(k)) continue;
    try {
      join(k);
    } catch {
      // Your list of looks can be full. It is tried again at the next start, and the others still move until then.
    }
  }
  const on = all.find((k) => k.id === worn);
  if (!on) return;
  const looks = looksNow().own.filter((l) => l.pair === pairOf(on));
  const ids = Object.fromEntries(looks.map((l) => [l.for, l.id]));
  for (const id of everySpace()) store('looks', { ...looksNow(), ...(load('looks', id) as object), ...ids }, id);
  for (const l of looks) chooseLook(l);
  // One that is only for the night was on by day, too.
  if (looks.length === 1) chooseTheme(looks[0]!.for);
}
