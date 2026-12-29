import { useSyncExternalStore } from 'react';
import { read } from '../settings';
import { store } from '../spaces/kept';
import { clean, type Look } from '../themes/look';
import { overrule } from '../themes/store';
import type { Theme } from '../themes/theme';
import { golden } from './golden';
import { paintWorld } from './paint';
import { sceneFault } from './shader';

/** The parts of the window that can each have their own hour. */
export type Part = 'list' | 'brief' | 'code';
export type FontOf = 'title' | 'text' | 'claude' | 'code';
type Face = { url: string; weight: string; style?: string };
export type World = {
  id: string;
  name: string;
  looks: Partial<Record<Theme, Look>>;
  parts: Record<Part, Theme>;
  fonts: Partial<Record<FontOf, Face[]>>;
  /** How large and heavy a title is. */
  title: { size: number; weight: number };
  /** How much of the panel's own colour stands under words, from 0 to 1. */
  calm: number;
  scene: string;
  picture: string;
  /** The shapes of each sign, on a field of 16 by 16. */
  signs: Record<string, string[]>;
};
/** As it is written, before anything in it was checked. */
export type Raw = Omit<World, 'looks' | 'parts'> & { looks: Record<string, unknown>; parts: Record<string, string> };

export const MOVES = {
  off: 'Off',
  still: 'Still',
  answers: 'When you act',
  always: 'Always',
} as const;
export type Moves = keyof typeof MOVES;
const KEY = 'golden';

let moves: Moves = 'off';
let world: World | null = null;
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

const hour = (x: string | undefined): Theme => (x === 'dark' ? 'dark' : 'light');
const LINE = /^[Mm][MmLlHhVvCcSsQqTtAaZz\d\s.,+-]{1,2000}$/;
/** A sign is the lines of a few shapes and nothing else. One that cannot be read is left out, and then Sift's own is drawn. */
const cleanSigns = (raw: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(raw).filter(([, all]) => all.length < 9 && all.every((d) => LINE.test(d))));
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
  return { ...raw, looks, parts, signs: cleanSigns(raw.signs) };
}

let fonts: Promise<unknown> | undefined;
const loadFonts = ({ id, fonts: all }: World) =>
  Promise.all(
    Object.entries(all).flatMap(([part, faces]) =>
      faces.map(async ({ url, weight, style = 'normal' }) => {
        const face = new FontFace(`${id}-${part}`, `url(${url})`, { weight, style });
        document.fonts.add(await face.load());
      }),
    ),
  );
/** Puts it on, or takes it off and leaves everything as it was before. */
async function show() {
  if (moves === 'off') {
    world = null;
    paintWorld(null);
    overrule(null);
    return tell();
  }
  const next = world ?? cleanWorld(golden);
  fonts ??= loadFonts(next);
  await fonts;
  // It may have been turned off again while the fonts came.
  if ((moves as Moves) === 'off') return;
  world = next;
  overrule(next.parts.brief);
  paintWorld(next);
  tell();
}
export function startWorld() {
  const kept = read<unknown>(KEY, 'off');
  moves = typeof kept === 'string' && Object.hasOwn(MOVES, kept) ? (kept as Moves) : 'off';
  if (moves !== 'off') void show();
}
export function chooseMoves(next: Moves) {
  store(KEY, next);
  moves = next;
  tell();
  void show();
}
