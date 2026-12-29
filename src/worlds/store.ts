import { useSyncExternalStore } from 'react';
import { read } from '../settings';
import { store } from '../spaces/kept';
import { clean, type Look } from '../themes/look';
import { overrule } from '../themes/store';
import type { Theme } from '../themes/theme';
import { paintWorld } from './paint';
import { sceneFault } from './shader';
import { cleanSigns, type Shape } from './signs';
import { cleanThings, type Things } from './things';

/** The parts of the window that can each have their own hour. */
export type Part = 'list' | 'brief' | 'code';
export type FontOf = 'title' | 'text' | 'claude' | 'code';
type Face = { url: string; weight: string; style?: string; stretch?: string };
export type World = {
  id: string;
  name: string;
  looks: Partial<Record<Theme, Look>>;
  parts: Record<Part, Theme>;
  fonts: Partial<Record<FontOf, Face[]>>;
  /** How large and heavy a title is. */
  title: { size: number; weight: number; width?: number };
  /** How much of the panel's own colour stands under words, from 0 to 1. */
  calm: number;
  scene: string;
  picture: string | null;
  /** How rows, titles and sheets come and go in it. */
  things: Things;
  /** The shapes of each sign, on a field of 16 by 16. */
  signs: Record<string, Shape[]>;
};
/** As it is written, before anything in it was checked. */
export type Raw = Omit<World, 'looks' | 'parts' | 'things' | 'signs'> & {
  looks: Record<string, unknown>;
  parts: Record<string, string>;
  things: unknown;
  signs: Record<string, unknown>;
};

export const MOVES = {
  still: 'Still',
  answers: 'When you act',
  always: 'Always',
} as const;
export type Moves = keyof typeof MOVES;
/** The theme you chose, or `off`. */
const CHOSEN = 'world';
const MOVING = 'worldMoves';

let moves: Moves = 'answers';
let chosen = 'off';
let world: World | null = null;
let themes: Record<string, Raw> | null = null;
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
/** All themes. They are a file of their own, because most people have none on, and Sift opens sooner without them. */
export async function loadThemes() {
  if (themes) return themes;
  themes = (await import('./themes')).THEMES;
  tell();
  return themes;
}
/** Null until they are loaded. */
export const useThemes = () => useSyncExternalStore(subscribe, () => themes);

const hour = (x: string | undefined): Theme => (x === 'dark' ? 'dark' : 'light');
/** Everything in a theme goes through a check, also one that comes with Sift. */
export function cleanWorld(raw: Raw): World {
  const fault = sceneFault(raw.scene);
  if (fault) throw new Error(fault);
  const looks = Object.fromEntries(
    Object.entries(raw.looks).flatMap(([t, l]) => {
      const look = clean(l);
      return look ? [[t, look]] : [];
    }),
  ) as World['looks'];
  const parts = { list: hour(raw.parts.list), brief: hour(raw.parts.brief), code: hour(raw.parts.code) };
  for (const p of Object.values(parts)) if (!looks[p]) throw new Error(`The theme has no ${p} look`);
  return { ...raw, looks, parts, things: cleanThings(raw.things), signs: cleanSigns(raw.signs) };
}

const fonts = new Map<string, Promise<unknown>>();
const loadFonts = ({ id, fonts: all }: World) =>
  Promise.all(
    Object.entries(all).flatMap(([part, faces]) =>
      faces.map(async ({ url, weight, style = 'normal', stretch = 'normal' }) => {
        const face = new FontFace(`${id}-${part}`, `url(${url})`, { weight, style, stretch });
        document.fonts.add(await face.load());
      }),
    ),
  );
function put(next: World | null) {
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
  const all = await loadThemes();
  // Another one may have been chosen while they came.
  if (chosen !== id) return;
  if (!Object.hasOwn(all, id)) return chooseWorld('off');
  const next = cleanWorld(all[id]!);
  if (!fonts.has(next.id)) fonts.set(next.id, loadFonts(next));
  await fonts.get(next.id);
  // Another one may have been chosen while the fonts came.
  if (chosen !== next.id) return;
  const still = moves === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!world || still || !document.startViewTransition) return put(next);
  // One theme gives way to the next as one picture to another. The window takes keys and clicks all the while.
  document.startViewTransition(() => put(next));
}
export function startWorld() {
  const [kept, how] = [read<unknown>(CHOSEN, 'off'), read<unknown>(MOVING, 'answers')];
  chosen = typeof kept === 'string' ? kept : 'off';
  moves = typeof how === 'string' && Object.hasOwn(MOVES, how) ? (how as Moves) : 'answers';
  if (chosen !== 'off') void show();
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
