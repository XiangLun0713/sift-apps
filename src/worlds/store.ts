import { useSyncExternalStore } from 'react';
import { read } from '../settings';
import { store } from '../spaces/kept';
import { isStill } from '../still';
import type { Look, Saved } from '../themes/look';
import { draftNow, lookNow, overrule, subscribe as onLook, wholeOf } from '../themes/store';
import { FACES } from './faces';
import { joinOld } from './join';
import { dropKept, idFor, type Kept, readKept, readPicture, writeKept } from './kept';
import { CAME_WITH_SIFT } from './old';
import { paintWorld } from './paint';
import { readTheme, type World } from './theme';

/** What makes one of your themes move. The theme itself stands with your looks, and its `pair` names this. */
export type Mine = Kept & { theme: World };
/** The one that is on, with its picture as text that an image can show. */
export type Worn = World & { id: string; image: string | null };

export const MOVES = {
  still: 'Still',
  answers: 'When you act',
  always: 'Always',
} as const;
export type Moves = keyof typeof MOVES;
/** The themes whose animation you turned on. Until 1.4 it was one id or `off`, and that one covered every look. */
const ON = 'world';
const MOVING = 'worldMoves';

let moves: Moves = 'answers';
let on: string[] = [];
let world: Worn | null = null;
let mine: Mine[] = [];
let left: string | null = null;
const heard = new Set<() => void>();
const tell = () => {
  for (const f of heard) f();
};
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
/** The theme that is on, once its fonts are there. */
export const useWorld = () => useSyncExternalStore(subscribe, () => world);
export const useMoves = () => useSyncExternalStore(subscribe, () => moves);
export const useOn = () => useSyncExternalStore(subscribe, () => on);
export const useMine = () => useSyncExternalStore(subscribe, () => mine);
/** What makes this look move, or undefined when it can't. */
export const movingOf = ({ pair }: Pick<Saved, 'pair'>) => (pair ? mine.find((m) => m.id === idFor(pair)) : undefined);

function setMine(next: Mine[]) {
  mine = next;
  tell();
}
function setOn(next: string[]) {
  store(ON, next);
  on = next;
  tell();
}
let loading: Promise<void> | undefined;
/** What you added, once. Each goes through the same check as on the day it came, so an older Sift's mistakes don't stay. */
export function loadMine(): Promise<void> {
  loading ??= readKept().then(
    (all) => {
      const good = all.flatMap((k) => {
        const { theme } = readTheme(k.text);
        return theme ? [{ ...k, theme }] : [];
      });
      const was = read<unknown>(ON, []);
      const worn = typeof was === 'string' ? was : null;
      joinOld(good, worn);
      setMine(good);
      if (worn) setOn(good.some((m) => m.id === worn) ? [worn] : []);
      void show();
    },
    (e) => {
      loading = undefined;
      throw e;
    },
  );
  return loading;
}

const fonts = new Map<string, Promise<unknown>>();
const loadFonts = (id: string, { fonts: all }: World) =>
  Promise.all(
    Object.entries(all).flatMap(([part, family]) =>
      FACES[family].map(async ({ url, weight, style = 'normal', stretch = 'normal' }) => {
        const face = new FontFace(`${id}-${part}`, `url(${url})`, { weight, style, stretch });
        document.fonts.add(await face.load());
      }),
    ),
  );
function put(next: Worn | null) {
  world = next;
  overrule(next?.parts.brief ?? null);
  paintWorld(next);
  tell();
}
/** The one that should be on now, in the colours as you have them. None while you make a look, which you want to see. */
function wanted(): { found: Mine; looks: World['looks'] } | null {
  const look = lookNow();
  const found = draftNow() ? undefined : movingOf(look);
  if (!found || !on.includes(found.id)) return null;
  const looks = Object.fromEntries(wholeOf(look).map(({ id: _, pair: __, ...l }): [string, Look] => [l.for, l]));
  return { found, looks: { ...found.theme.looks, ...looks } };
}
let shown = '';
let turn = 0;
/** Puts on what belongs to the look you use, or takes it off and leaves the look. */
async function show() {
  const next = wanted();
  const key = next ? JSON.stringify([next.found.id, next.found.text, next.looks]) : '';
  if (key === shown) return;
  shown = key;
  const now = ++turn;
  if (!next) return put(null);
  const { found, looks } = next;
  const { id, theme, name } = found;
  const image = theme.picture ? await readPicture(id).catch(() => null) : null;
  if (!fonts.has(id)) fonts.set(id, loadFonts(id, theme));
  // Without its fonts it has those of the Mac.
  await fonts.get(id)!.catch(() => {});
  // Another one may have been chosen meanwhile.
  if (now !== turn) return;
  const worn = { ...theme, looks, name, id, image };
  const still = moves === 'still' || isStill();
  if (!world || still || !document.startViewTransition) return put(worn);
  // One theme gives way to the next as one picture to another. The window takes keys and clicks all the while.
  document.startViewTransition(() => now === turn && put(worn));
}
export function startWorld() {
  const [kept, how] = [read<unknown>(ON, []), read<unknown>(MOVING, 'answers')];
  if (Array.isArray(kept)) on = kept.filter((id) => typeof id === 'string');
  else if (typeof kept === 'string' && Object.hasOwn(CAME_WITH_SIFT, kept)) {
    left = CAME_WITH_SIFT[kept]!;
    setOn([]);
  }
  moves = typeof how === 'string' && Object.hasOwn(MOVES, how) ? (how as Moves) : 'answers';
  onLook(() => void show());
  // When it cannot be read now, what you turned on stays so for the next start.
  void loadMine().catch(() => {});
}
/** The name of a theme that was on and no longer comes with Sift. It is given once. */
export function takeLeft() {
  const name = left;
  left = null;
  return name;
}
/** Turns the animation of one theme on or off. The theme itself stays. */
export function animate(id: string, next: boolean) {
  setOn(next ? [...on.filter((o) => o !== id), id] : on.filter((o) => o !== id));
  void show();
}
export function chooseMoves(next: Moves) {
  store(MOVING, next);
  moves = next;
  tell();
}

/** Keeps what makes a theme move, once it was read and found good. It takes the place of one with that pair. */
export async function keep(pair: string, name: string, text: string, picture: string | null): Promise<Mine> {
  await loadMine();
  const { theme, faults } = readTheme(text);
  if (!theme) throw new Error(faults[0]);
  const kept = { id: idFor(pair), name, text };
  await writeKept(kept, picture);
  const next = { ...kept, theme };
  if (movingOf({ pair })) {
    // The newer one can have other fonts.
    for (const f of document.fonts) if (f.family.replaceAll('"', '').startsWith(kept.id)) document.fonts.delete(f);
    fonts.delete(kept.id);
  }
  setMine([...mine.filter((m) => m.id !== kept.id), next]);
  void show();
  return next;
}
/** Takes it off this Mac, and gives what brings back exactly what was there. Null for a theme that has none. */
export async function drop(pair: string): Promise<(() => Promise<unknown>) | null> {
  await loadMine();
  const was = movingOf({ pair });
  if (!was) return null;
  const picture = was.theme.picture ? await readPicture(was.id) : null;
  await dropKept(was.id);
  setMine(mine.filter((m) => m !== was));
  void show();
  return () => keep(pair, was.name, was.text, picture);
}
