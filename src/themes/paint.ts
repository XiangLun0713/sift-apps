import base from '../tokens/base.tokens.json';
import { NAMES } from '../tokens/own';
import type { FONTS, Look } from './look';
import { litGround, solve, type Solved } from './solve';

const SANS = { system: null, rounded: 'ui-rounded, "SF Pro Rounded", -apple-system, sans-serif' };
const SERIF = {
  newyork: 'ui-serif, "New York", Georgia, serif',
  charter: 'Charter, "Iowan Old Style", Georgia, serif',
  georgia: 'Georgia, serif',
};
const MONO = {
  sf: 'ui-monospace, "SF Mono", Menlo, monospace',
  menlo: 'Menlo, monospace',
  monaco: 'Monaco, Menlo, monospace',
  courier: '"Courier New", Courier, monospace',
} satisfies Record<keyof typeof FONTS.code, string>;

type Values = Record<string, string>;
/** The names of tokens.css with the values of a theme. Only from checked data, and nothing in it is text of a person. */
export function valuesOf(look: Look, { colours, shine }: Solved = solve(look)): Values {
  const values: Values = Object.fromEntries(NAMES.map((n) => [`--${n}`, colours[n]]));
  Object.assign(values, {
    '--lit-win': litGround(colours.win, shine.plain),
    '--lit-side': litGround(colours.side, shine.plain),
    '--lit-src': litGround(colours.src, shine.code),
  });
  for (const [i, size] of ['small', 'medium', 'large'].entries())
    if (look.corners) values[`--radius-${size}`] = `${look.corners[i]}px`;
  const { text, claude, code } = look.fonts ?? {};
  if (text && SANS[text]) values['--sans'] = SANS[text];
  if (claude) values['--serif'] = SERIF[claude];
  if (code) values['--mono'] = MONO[code];
  return values;
}
/** The spaces with more or less room. Compact has its own, and wins. */
export function spacesOf({ room = 100 }: Look): Values {
  if (room === 100) return {};
  const { $type: _, ...spaces } = base.space;
  return Object.fromEntries(
    Object.entries(spaces).map(([n, { $value }]) => [
      `--space-${n}`,
      `${Math.max(1, Math.round(($value.value * room) / 50) / 2)}px`,
    ]),
  );
}
const isPlain = (look: Look) =>
  !Object.keys(look.colours).length && !look.corners && !look.fonts && !look.room && !look.back;

let sheet: CSSStyleSheet | undefined;
/** Sets the values once, on the root. Sift's own two set nothing at all. */
export function paint(look: Look) {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(":root {} :root:not([data-density='compact']) {}");
    document.adoptedStyleSheets.push(sheet);
  }
  const both = isPlain(look) ? [{}, {}] : [valuesOf(look), spacesOf(look)];
  both.forEach((values: Values, i) => {
    const { style } = sheet!.cssRules[i] as CSSStyleRule;
    for (const name of [...style]) if (!(name in values)) style.removeProperty(name);
    for (const [name, value] of Object.entries(values)) style.setProperty(name, value);
  });
}
