import base from '../src/tokens/base.tokens.json';
import compact from '../src/tokens/compact.tokens.json';
import { contrast, over } from '../src/tokens/contrast';
import { NAMES, SIFT, WORDS } from '../src/tokens/own';

export type Named = { name: string; light: string; dark: string; use: string };
type Group = { [name: string]: unknown };

/** As scripts/tokens.ts writes a value. That one needs Bun, and this runs in the page. A test holds them together. */
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map((f: string) => (f.includes(' ') ? `"${f}"` : f)).join(', ');
  const v = value as { value: number; unit: string };
  return `${v.value}${v.unit}`;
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

export const COLOURS: Named[] = NAMES.map((n) => ({
  name: `--${n}`,
  light: SIFT.light[n],
  dark: SIFT.dark[n],
  use: WORDS[n],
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
