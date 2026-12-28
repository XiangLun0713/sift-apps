import base from '../src/tokens/base.tokens.json';
import compact from '../src/tokens/compact.tokens.json';
import { contrast, over } from '../src/tokens/contrast';
import dark from '../src/tokens/dark.tokens.json';
import light from '../src/tokens/light.tokens.json';

export type Named = { name: string; light: string; dark: string; use: string };
type Group = { [name: string]: unknown };

/** As scripts/tokens.ts writes a value. That one needs Bun, and this runs in the page. A test holds them together. */
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map((f: string) => (f.includes(' ') ? `"${f}"` : f)).join(', ');
  const v = value as { hex?: string; alpha?: number; value?: number; unit?: string };
  if (!v.hex) return `${v.value}${v.unit}`;
  const alpha = Math.round((v.alpha ?? 1) * 255);
  return alpha < 255 ? `${v.hex}${alpha.toString(16).padStart(2, '0')}` : v.hex;
}
function walk(group: Group, path: string[]): [name: string, value: string, use: string][] {
  if (group.$value !== undefined)
    return [[`--${path.join('-')}`, text(group.$value), (group.$description as string | undefined) ?? '']];
  return Object.entries(group)
    .filter(([name]) => !name.startsWith('$'))
    .flatMap(([name, inner]) => walk(inner as Group, [...path, name]));
}
const same = (group: Group, path: string[]): Named[] =>
  walk(group, path).map(([name, value, use]) => ({ name, light: value, dark: value, use }));

const night = new Map(walk(dark.color, []).map(([name, value]) => [name, value]));
export const COLOURS: Named[] = walk(light.color, []).map(([name, value, use]) => ({
  name,
  light: value,
  dark: night.get(name) ?? '',
  use,
}));
const close = new Map(walk(compact.space, ['space']).map(([name, value]) => [name, value]));
/** What each space is in compact. */
export const closer = (name: string) => close.get(name);
export const SPACES = same(base.space, ['space']).sort(
  (a, b) => Number.parseInt(a.light, 10) - Number.parseInt(b.light, 10),
);
export const CORNERS = same(base.radius, ['radius']);
export const SIZES = same(base.type, ['type']);
export const TIMES = same(base.motion, ['motion']);
export const FONTS = same(base.font, []);

const GROUNDS = ['--win', '--side', '--src', '--raise'];
const WRITTEN = ['--ink', '--mid', '--dim', '--low', '--med', '--high'];
/** The weakest contrast of a text colour on the plain grounds. Null for a colour that nothing is written in there. */
export function weakest(name: string, theme: 'light' | 'dark'): number | null {
  if (!WRITTEN.includes(name)) return null;
  const of = (n: string) => COLOURS.find((c) => c.name === n)![theme];
  return Math.min(...GROUNDS.map((g) => contrast(over(of(name), of(g)), of(g))));
}
