import { useSyncExternalStore } from 'react';
import { read } from '../settings';
import { store } from '../spaces/kept';
import { isStill } from '../still';
import { overrule } from '../themes/store';
import { FACES } from './faces';
import { dropKept, type Kept, newId, readKept, readPicture, writeKept } from './kept';
import { CAME_WITH_SIFT } from './old';
import { paintWorld } from './paint';
import { readTheme, type World } from './theme';

/** One you added. */
export type Mine = Kept & { theme: World };
/** The one that is on, with its picture as text that an image can show. */
export type Worn = World & { id: string; image: string | null };

export const MOVES = {
  still: 'Still',
  answers: 'When you act',
  always: 'Always',
} as const;
export type Moves = keyof typeof MOVES;
/** The theme you chose, or `off`. */
const CHOSEN = 'world';
const MOVING = 'worldMoves';
export const MOST = 40;

let moves: Moves = 'answers';
let chosen = 'off';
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
export const useChosen = () => useSyncExternalStore(subscribe, () => chosen);
export const useMine = () => useSyncExternalStore(subscribe, () => mine);
export const mineNow = () => mine;
export const chosenNow = () => chosen;

const byName = (a: Mine, b: Mine) => a.name.localeCompare(b.name, 'en');
function setMine(next: Mine[]) {
  mine = next.toSorted(byName);
  tell();
}
let loading: Promise<void> | undefined;
/** What you added, once. Each goes through the same check as on the day it came, so an older Sift's mistakes don't stay. */
export function loadMine(): Promise<void> {
  loading ??= readKept().then(
    (all) =>
      setMine(
        all.flatMap((k) => {
          const { theme } = readTheme(k.text);
          return theme ? [{ ...k, theme }] : [];
        }),
      ),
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
/** Puts the chosen one on, or takes it off and leaves everything as it was before. */
async function show() {
  if (chosen === 'off') return put(null);
  if (world?.id === chosen) return;
  const id = chosen;
  try {
    await loadMine();
  } catch {
    // What you chose stays chosen: it may be readable again at the next start.
    return put(null);
  }
  // Another one may have been chosen meanwhile, here and below.
  if (chosen !== id) return;
  const found = mine.find((m) => m.id === id);
  if (!found) return chooseWorld('off');
  const { theme, name } = found;
  const image = theme.picture ? await readPicture(id).catch(() => null) : null;
  if (!fonts.has(id)) fonts.set(id, loadFonts(id, theme));
  // Without its fonts it has those of the Mac.
  await fonts.get(id)!.catch(() => {});
  if (chosen !== id || !mine.includes(found)) return;
  const next = { ...theme, name, id, image };
  const still = moves === 'still' || isStill();
  if (!world || still || !document.startViewTransition) return put(next);
  // One theme gives way to the next as one picture to another. The window takes keys and clicks all the while.
  document.startViewTransition(() => put(next));
}
export function startWorld() {
  const [kept, how] = [read<unknown>(CHOSEN, 'off'), read<unknown>(MOVING, 'answers')];
  chosen = typeof kept === 'string' ? kept : 'off';
  moves = typeof how === 'string' && Object.hasOwn(MOVES, how) ? (how as Moves) : 'answers';
  if (Object.hasOwn(CAME_WITH_SIFT, chosen)) {
    left = CAME_WITH_SIFT[chosen]!;
    chooseWorld('off');
  }
  if (chosen !== 'off') void show();
}
/** The name of a theme that was on and no longer comes with Sift. It is given once. */
export function takeLeft() {
  const name = left;
  left = null;
  return name;
}
/** `off` brings your own look back. */
export function chooseWorld(id: string) {
  chosen = id;
  store(CHOSEN, chosen);
  tell();
  void show();
}
export function chooseMoves(next: Moves) {
  store(MOVING, next);
  moves = next;
  tell();
}

/** Keeps one that was read and found good. With an id it takes the place of that one, also on screen. */
export async function keep(name: string, text: string, picture: string | null, id = newId()): Promise<Mine> {
  await loadMine();
  const { theme, faults } = readTheme(text);
  if (!theme) throw new Error(faults[0]);
  const others = mine.filter((m) => m.id !== id);
  if (others.length >= MOST) throw new Error(`${MOST} moving themes is the most. Remove one first.`);
  const kept = { id, name, text };
  await writeKept(kept, picture);
  const next = { ...kept, theme };
  setMine([...others, next]);
  if (world?.id === id) {
    world = null;
    // The newer one can have other fonts.
    for (const f of document.fonts) if (f.family.replaceAll('"', '').startsWith(id)) document.fonts.delete(f);
    fonts.delete(id);
    await show();
  }
  return next;
}
/** Takes it off this Mac. Gives what brings back exactly what was there, and whether it was on. */
export async function removeMine(id: string) {
  await loadMine();
  const was = mine.find((m) => m.id === id);
  if (!was) throw new Error('This theme is already gone');
  const picture = was.theme.picture ? await readPicture(id) : null;
  await dropKept(id);
  const wasOn = chosen === id;
  setMine(mine.filter((m) => m.id !== id));
  if (wasOn) chooseWorld('off');
  return {
    wasOn,
    undo: async () => {
      const back = await keep(was.name, was.text, picture, id);
      if (wasOn && chosen === 'off') chooseWorld(id);
      return back;
    },
  };
}
