import { spacesOf, valuesOf } from '../themes/paint';
import { solve } from '../themes/solve';
import type { Worn } from './store';
import type { Part } from './theme';

const WHERE: Record<Part, string> = {
  list: '#bar, .panel[data-panel="list"]',
  // The last one is the right column of a settings page, which is no code.
  brief:
    '#act, .panel[data-panel="brief"], .panel[data-place]:not([data-panel="list"], [data-panel="code"]), [data-page] .panel[data-panel="code"]',
  code: '.panel[data-panel="code"]',
};
const say = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([n, v]) => `${n}:${v}`)
    .join(';');
let sheet: CSSStyleSheet | undefined;
/** One sheet, written from checked values only. Each part of the window has the colours of its own hour. */
export function paintWorld(w: Worn | null) {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets.push(sheet);
  }
  document.documentElement.toggleAttribute('data-world', !!w);
  if (!w) return sheet.replaceSync('');
  const fonts = {
    '--sans': `"${w.id}-text", -apple-system, sans-serif`,
    '--serif': `"${w.id}-claude", ui-serif, Georgia, serif`,
    '--mono': `"${w.id}-code", ui-monospace, Menlo, monospace`,
  };
  const main = w.looks[w.parts.brief]!;
  const rules = [
    `:root:root{${say({ ...valuesOf(main), ...fonts })}}`,
    // The spaces of Compact are smaller already, so there the ones of the look stand back.
    `:root:root:not([data-density='compact']){${say(spacesOf(main))}}`,
  ];
  for (const part of ['list', 'brief', 'code'] as const) {
    const look = w.looks[w.parts[part]]!;
    const { colours } = solve({ ...look, back: undefined });
    const values = valuesOf({ ...look, back: undefined, shine: undefined }, solve({ ...look, back: undefined }));
    rules.push(`${WHERE[part]}{${say({ ...values, ...fonts })};color:${colours.ink};color-scheme:${w.parts[part]}}`);
  }
  const { size, weight, width } = w.title;
  rules.push(
    `#brief h1{font-family:"${w.id}-title",var(--sans);font-weight:${weight};font-stretch:${width}%;letter-spacing:0}`,
    `#brief h1{font-size:calc(var(--type-title-size) * ${size});line-height:1.12}`,
  );
  sheet.replaceSync(rules.join('\n'));
}
