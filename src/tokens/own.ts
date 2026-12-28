import dark from './dark.tokens.json' with { type: 'json' };
import light from './light.tokens.json' with { type: 'json' };

type Token = { $value: { hex: string; alpha?: number }; $description: string };
export type Name = Exclude<keyof typeof light.color, '$type'>;
export type Colours = Record<Name, string>;

const { $type: _day, ...day } = light.color;
const { $type: _night, ...night } = dark.color;
export const NAMES = Object.keys(day) as Name[];
export const isName = (n: string): n is Name => Object.hasOwn(day, n);

/** As scripts/tokens.ts writes a colour. That one needs Bun, and this runs in the page. A test holds them together. */
function hexOf({ $value: { hex, alpha = 1 } }: Token): string {
  const a = Math.round(alpha * 255);
  return a < 255 ? hex + a.toString(16).padStart(2, '0') : hex;
}
const all = (group: Record<Name, Token>) => Object.fromEntries(NAMES.map((n) => [n, hexOf(group[n])])) as Colours;
/** Sift's own colours, as they are in tokens.css. */
export const SIFT = { light: all(day), dark: all(night) };
/** What each is for, in plain words. */
export const WORDS = Object.fromEntries(NAMES.map((n) => [n, day[n].$description])) as Colours;
