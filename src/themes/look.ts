import { isEmoji } from '../emoji';
import { isName, type Name } from '../tokens/own';
import type { Theme } from './theme';

export const DRAWINGS = { dots: 'Dots', lines: 'Lines', waves: 'Waves', grid: 'Grid' };
export type Drawing = keyof typeof DRAWINGS;
/** Fonts that every Mac has. Claude's words always have a serif, because that says that Claude wrote them. */
export const FONTS = {
  text: { system: 'System', rounded: 'Rounded' },
  claude: { newyork: 'New York', charter: 'Charter', georgia: 'Georgia' },
  code: { sf: 'SF Mono', menlo: 'Menlo', monaco: 'Monaco', courier: 'Courier' },
};
export type Fonts = { [K in keyof typeof FONTS]?: keyof (typeof FONTS)[K] };

/** What stands behind everything: a gradient or the ground, and at most one thing on it. */
export type Backdrop = {
  gradient?: { colours: string[]; angle: number };
  art?: { drawing: Drawing; colour: Name } | { emoji: string[] } | { picture: string };
};
/** All that a theme can say. It never holds a style, a word that a style would read, or an address. */
export type Look = {
  name: string;
  for: Theme;
  /** What is left out is worked out from the ground and the text. */
  colours: Partial<Record<Name, string>>;
  corners?: [small: number, medium: number, large: number];
  fonts?: Fonts;
  /** All spaces, in percent. */
  room?: number;
  back?: Backdrop;
  /** How much of the backdrop is seen through the panels, in percent. */
  shine?: number;
};
/** `pair` is the same for a light and a dark one that came together, and names what makes them move. */
export type Saved = Look & { id: string; pair?: string };
export const plainLook = ({ id: _, pair: __, ...look }: Saved): Look => look;
/** What stands for a look and the other half of it, when there is one. */
export const setOf = ({ id, pair }: Saved) => pair ?? id;

export const LONGEST_NAME = 40;
/** As many as Sift 1.3 could hold, when themes that move had a list of their own. */
export const MOST = 120;
export const CORNER = { least: 0, most: 16 };
export const ROOM = { least: 75, most: 125, step: 5 };
export const SHINE = 40;
/** Colours that lie on another one and let it through. */
export const THIN: readonly Name[] = ['line', 'hair', 'hover', 'sel', 'key', 'veil', 'news'];
/** The colours of the theme that a drawing can have. None that says risk or status. */
export const PENS = {
  mid: 'Second text',
  ink: 'Text',
  kw: 'Words of the language',
  str: 'Text in code',
  num: 'Numbers',
};
export type Pen = keyof typeof PENS;

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const within = (x: unknown, { least, most }: { least: number; most: number }) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(least, Math.min(most, x))) : undefined;
const isOne = <T extends object>(of: T, x: unknown): x is keyof T => typeof x === 'string' && Object.hasOwn(of, x);

export const cleanName = (x: unknown) => {
  const text = typeof x === 'string' ? x.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim() : '';
  return [...text].slice(0, LONGEST_NAME).join('').trim();
};
/** Only a colour in figures. A word, a function and an address are none. */
export const cleanHex = (x: unknown, thin = false): string | undefined =>
  typeof x === 'string' && (thin ? /^#[\da-f]{6}(?:[\da-f]{2})?$/i : /^#[\da-f]{6}$/i).test(x)
    ? x.toLowerCase()
    : undefined;

function cleanBack(raw: unknown): Backdrop | undefined {
  if (!isRecord(raw)) return undefined;
  const back: Backdrop = {};
  if (isRecord(raw.gradient)) {
    const colours = list(raw.gradient.colours).flatMap((c) => cleanHex(c) ?? []);
    if (colours.length >= 2)
      back.gradient = { colours: colours.slice(0, 3), angle: within(raw.gradient.angle, { least: 0, most: 360 }) ?? 0 };
  }
  if (isRecord(raw.art)) {
    const { drawing, colour, emoji, picture } = raw.art;
    const some = list(emoji).filter((e): e is string => typeof e === 'string' && isEmoji(e));
    if (isOne(DRAWINGS, drawing)) back.art = { drawing, colour: isOne(PENS, colour) ? colour : 'mid' };
    else if (some.length) back.art = { emoji: some.slice(0, 3) };
    else if (typeof picture === 'string' && /^[\da-f-]{36}$/.test(picture)) back.art = { picture };
  }
  return back.gradient || back.art ? back : undefined;
}

/** Every theme goes through here, also your own from the last start. It knows each field and drops the rest. */
export function clean(raw: unknown): Look | null {
  if (!isRecord(raw) || (raw.for !== 'light' && raw.for !== 'dark')) return null;
  const colours = Object.entries(isRecord(raw.colours) ? raw.colours : {}).flatMap(([n, x]) => {
    const hex = isName(n) && cleanHex(x, THIN.includes(n));
    return hex ? [[n, hex] as const] : [];
  });
  const look: Look = { name: cleanName(raw.name) || 'Look', for: raw.for, colours: Object.fromEntries(colours) };
  const corners = list(raw.corners).map((c) => within(c, CORNER));
  if (corners.length === 3 && corners.every((c) => c !== undefined)) look.corners = corners as Look['corners'];
  if (isRecord(raw.fonts)) {
    const { text, claude, code } = raw.fonts;
    const fonts: Fonts = {
      ...(isOne(FONTS.text, text) && { text }),
      ...(isOne(FONTS.claude, claude) && { claude }),
      ...(isOne(FONTS.code, code) && { code }),
    };
    if (Object.keys(fonts).length) look.fonts = fonts;
  }
  const room = within(raw.room, ROOM);
  if (room !== undefined && room !== 100) look.room = room;
  const back = cleanBack(raw.back);
  if (back) look.back = back;
  const shine = within(raw.shine, { least: 0, most: SHINE });
  if (shine) look.shine = shine;
  return look;
}

/** Your own, from what was kept. One that cannot be read is left out. */
export function cleanSaved(raw: unknown): Saved[] {
  const seen = new Set<string>();
  return list(raw)
    .flatMap((x) => {
      const look = clean(x);
      const id = isRecord(x) ? x.id : null;
      if (!look || typeof id !== 'string' || !/^own-[\da-f-]{36}$/.test(id) || seen.has(id)) return [];
      seen.add(id);
      const { pair } = x as { pair?: unknown };
      const half = `${String(pair)} ${look.for}`;
      if (typeof pair !== 'string' || !/^[\da-f-]{36}$/.test(pair) || seen.has(half)) return [{ ...look, id }];
      seen.add(half);
      return [{ ...look, id, pair }];
    })
    .slice(0, MOST);
}
