import { clean, cleanName, type Look } from '../themes/look';
import type { Theme } from '../themes/theme';
import { type Dock, DOCKS, FAMILIES, type Family } from './families';
import { sceneFault } from './shader';
import { cleanSigns, type Shape } from './signs';
import { cleanThings, type Things } from './things';

/** The parts of the window that can each have their own hour. */
export type Part = 'list' | 'brief' | 'code';
export type FontOf = 'title' | 'text' | 'claude' | 'code';
/** A theme that moves, as Sift draws it. All of it is checked: words from short lists, numbers in bounds, and one scene. */
export type World = {
  name: string;
  looks: Partial<Record<Theme, Look>>;
  parts: Record<Part, Theme>;
  fonts: Record<FontOf, Family>;
  /** How large and heavy a title is. */
  title: { size: number; weight: number; width: number };
  /** How much of the panel's own colour stands under words, from 0 to 1. */
  calm: number;
  scene: string;
  /** The sign of the picture that belongs to it, so that no other one is taken for it. */
  picture: string | null;
  /** Its picture in the Dock. */
  icon: Dock | null;
  /** How rows, titles and sheets come and go in it. */
  things: Things;
  /** The shapes of each sign, on a field of 16 by 16. */
  signs: Record<string, Shape[]>;
};
/** Tells the file of a theme that can move from the code of one that can't. */
export const isMoving = (text: string) => text.trimStart().startsWith('{');
const KNOWN = ['name', 'parts', 'fonts', 'title', 'calm', 'icon', 'picture', 'things', 'looks', 'signs', 'scene'];

type Loose = Record<string, unknown>;
const part = (x: unknown): Loose => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : {});
const within = (x: unknown, lo: number, hi: number, or: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : or;
const isOne = <T extends string>(all: readonly T[], x: unknown): x is T => all.includes(x as T);
const isHour = (x: unknown): x is Theme => x === 'light' || x === 'dark';

/**
 * A theme from its file, or what is wrong with it. Anyone can have written it, so it is read as data: nothing in it is a
 * style, an address or a program, but for the scene, which only gives a colour for each point.
 */
export function readTheme(text: string): { theme: World | null; faults: string[] } {
  const faults: string[] = [];
  let raw: Loose;
  try {
    raw = part(JSON.parse(text));
  } catch {
    return { theme: null, faults: ['It is not JSON'] };
  }
  for (const key of Object.keys(raw)) if (!KNOWN.includes(key)) faults.push(`It has “${key}”, which nothing uses`);
  const name = cleanName(raw.name);
  if (!name || name !== raw.name) faults.push('It needs a name of plain letters');
  const looks: World['looks'] = {};
  for (const hour of ['light', 'dark'] as const) {
    const look = clean(part(raw.looks)[hour]);
    if (look?.for === hour)
      looks[hour] = { ...look, back: look.back?.art && 'picture' in look.back.art ? undefined : look.back };
  }
  const said = part(raw.parts);
  const parts = {} as World['parts'];
  for (const p of ['list', 'brief', 'code'] as const) {
    const hour = said[p];
    if (isHour(hour) && looks[hour]) parts[p] = hour;
    else faults.push(`The ${p} needs “light” or “dark”, and a look for that`);
  }
  const fonts = {} as World['fonts'];
  for (const f of ['title', 'text', 'claude', 'code'] as const) {
    const family = part(raw.fonts)[f];
    if (isOne(FAMILIES, family)) fonts[f] = family;
    else faults.push(`The font for ${f} is not one that Sift has`);
  }
  const { picture = null, icon = null } = raw;
  if (picture !== null && !(typeof picture === 'string' && /^[\da-f]{64}$/.test(picture)))
    faults.push('The picture is not named by its SHA-256');
  if (icon !== null && !isOne(DOCKS, icon)) faults.push('The icon for the Dock is not one that Sift has');
  const lines = Array.isArray(raw.scene) && raw.scene.every((l) => typeof l === 'string') ? raw.scene : null;
  const scene = lines?.join('\n') ?? '';
  const fault = lines ? sceneFault(scene) : 'The scene has to be a list of lines';
  if (fault) faults.push(fault);
  if (faults.length) return { theme: null, faults };
  const title = part(raw.title);
  const theme: World = {
    name,
    looks,
    parts,
    fonts,
    title: {
      size: within(title.size, 0.8, 2, 1),
      weight: within(title.weight, 100, 900, 600),
      width: within(title.width, 50, 150, 100),
    },
    calm: within(raw.calm, 0.1, 1, 0.3),
    scene,
    picture: picture as string | null,
    icon: icon as Dock | null,
    things: cleanThings(raw.things),
    signs: cleanSigns(part(raw.signs)),
  };
  return { theme, faults };
}
