/**
 * Every space, size, corner, time and colour has a name. The names are kept in src/tokens/, in the format of the W3C
 * Design Tokens group, and this writes src/tokens/tokens.css from them: `bun run tokens`.
 * Loose values from before the names are counted in quality/styles.json, by file and kind. A count may only go down.
 */
import { join } from 'node:path';
import { type Counts, lowered, over, under } from './lint';
import type { Source } from './rules';

type Colour = { components: number[]; alpha?: number; hex: string };
type Size = { value: number; unit: string };
type Value = Colour | Size | string[] | number;
type Group = { [name: string]: Group | Value | string | undefined };
type Token = { path: string[]; type: string; value: Value };
/** `compact` has other values for some names of `base`, and none of its own. */
export type Themes = { base: Group; light: Group; dark: Group; compact: Group };

/** A type written on a group holds for all in it. */
export function tokens(group: Group, path: string[] = [], type = ''): Token[] {
  const kind = typeof group.$type === 'string' ? group.$type : type;
  if (group.$value !== undefined) return [{ path, type: kind, value: group.$value as Value }];
  return Object.entries(group)
    .filter(([name]) => !name.startsWith('$'))
    .flatMap(([name, inner]) => tokens(inner as Group, [...path, name], kind));
}

const byte = (n: number) =>
  Math.round(n * 255)
    .toString(16)
    .padStart(2, '0');
const colour = ({ components, alpha = 1 }: Colour) =>
  `#${components.map(byte).join('')}${alpha < 1 ? byte(alpha) : ''}`;

function text({ type, value }: Token): string {
  if (type === 'color') return colour(value as Colour);
  if (type === 'fontFamily') return (value as string[]).map((f) => (f.includes(' ') ? `"${f}"` : f)).join(', ');
  if (typeof value === 'number') return String(value);
  const { value: n, unit } = value as Size;
  return `${n}${unit}`;
}
/** Colours and fonts are used everywhere, so their names stay short: `--ink`, not `--color-ink`. */
const nameOf = ({ path }: Token) => `--${(path[0] === 'color' || path[0] === 'font' ? path.slice(1) : path).join('-')}`;

export function css({ base, light, dark, compact }: Themes): string {
  const night = new Map(tokens(dark).map((t) => [nameOf(t), text(t)]));
  const day = tokens(light);
  const alone = [...day.map(nameOf), ...night.keys()].filter((n) => !night.has(n) || !day.some((t) => nameOf(t) === n));
  if (alone.length) throw new Error(`Only one theme has ${alone.join(', ')}`);
  const close = tokens(compact);
  const first = new Set(tokens(base).map(nameOf));
  // Only the spaces, or a text or a corner would change with them.
  const odd = close.map(nameOf).filter((n) => !n.startsWith('--space-') || !first.has(n));
  if (odd.length) throw new Error(`Compact can only change a space that has a name, not ${odd.join(', ')}`);
  const lines = [
    ...tokens(base).map((t) => `${nameOf(t)}: ${text(t)};`),
    ...day.map((t) => `${nameOf(t)}: light-dark(${text(t)}, ${night.get(nameOf(t))});`),
  ];
  const block = (where: string, all: string[]) => `${where} {\n${all.map((l) => `  ${l}\n`).join('')}}\n`;
  const less = close.map((t) => `${nameOf(t)}: ${text(t)};`);
  return `/* Made by \`bun run tokens\` from the files beside it. Change those. */\n${block(':root', lines)}${block(":root[data-density='compact']", less)}`;
}

const LENGTH = /(?<![\w.#-])-?\d*\.?\d+(?:px|r?em)\b/g;
/** What must be a name, by kind: in which properties, what is loose there, and which names to use. */
const KINDS: [kind: string, property: RegExp, loose: RegExp, names: string][] = [
  ['colour', /./, /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklch|oklab)a?\(/gi, 'a colour'],
  ['space', /^(?:padding|margin|gap$|row-gap|column-gap)/, LENGTH, '--space-'],
  ['corner', /radius$/, LENGTH, '--radius-'],
  ['text', /^font(?:-size)?$/, LENGTH, '--type-'],
  // Only a change of state has a named time. How a pet wags its tail is drawing.
  ['time', /^transition/, /(?<![\w.-])\d*\.?\d+m?s\b/g, '--motion-'],
];
/** The loose values in a style file, by file and kind. A fallback such as `var(--c, 4px)` is one too. */
export function loose({ path, text: all }: Source): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const plain = all.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, property, value] of plain.matchAll(/(?<=[;{]\s*)(-{0,2}[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/g))
    for (const [kind, where, find] of KINDS)
      if (where.test(property!))
        for (const [v] of value!.matchAll(find))
          if (Number.parseFloat(v) !== 0) (out[`${path} ${kind}`] ??= []).push(v);
  return out;
}
/** The phone gets a page of its own, with its own few colours. */
const COUNTED = /^src\/(?!tokens\/).*\.css$/;
const looseIn = (files: Source[]): Record<string, string[]> =>
  Object.assign({}, ...files.filter((f) => COUNTED.test(f.path)).map(loose)) as Record<string, string[]>;
export const counted = (files: Source[]): Counts =>
  Object.fromEntries(Object.entries(looseIn(files)).map(([k, all]) => [k, all.length]));

/**
 * What is loose beyond the counts. The value that is too much is named first when there is a name for just that size,
 * because no style file has such a value left. Otherwise the rarest ones come first.
 */
export function named(files: Source[], allowed: Counts, made: string): string[] {
  // The first block is the one that holds everywhere.
  const names = [...made.split('\n}')[0]!.matchAll(/(--[\w-]+): ([^;]+);/g)];
  const found = looseIn(files);
  const now = counted(files);
  const more = over(now, allowed).map((k) => {
    const start = KINDS.find(([kind]) => k.endsWith(` ${kind}`))![3];
    const times = new Map<string, number>();
    for (const v of found[k]!) times.set(v, (times.get(v) ?? 0) + 1);
    const use = (v: string) => names.find(([, name, value]) => value === v && name!.startsWith(start))?.[1];
    const list = [...times]
      .sort(([a, n], [b, m]) => Number(!!use(b)) - Number(!!use(a)) || n - m)
      .slice(0, 5)
      .map(([v]) => (use(v) ? `${v} (use var(${use(v)}))` : v));
    return `${k}: ${now[k]} loose, ${allowed[k] ?? 0} allowed. Look for ${list.join(', ')}. Use ${start}${start.endsWith('-') ? '…' : ''} from ${MADE}`;
  });
  const fewer = under(now, allowed).map(
    (k) => `${k} is better than ${COUNTS} allows. Keep it that way: bun run tokens`,
  );
  return [...more, ...fewer];
}

/** Grounds that small notes are too pale on. A rule that paints one gives them the colour of second text. */
export const pale = (files: Source[]): string[] =>
  files
    .filter((f) => COUNTED.test(f.path))
    .flatMap(({ path, text: all }) =>
      [...all.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(
          ([, , body]) =>
            /background(?:-color)?:\s*var\(--(?:sel|addn|deln)\)/.test(body!) && !/--dim:\s*var\(--mid\)/.test(body!),
        )
        .map(([, rule]) => `${path}: ${rule!.trim()} needs --dim: var(--mid), or small notes on it are too pale`),
    );

const root = join(import.meta.dir, '..');
export const MADE = 'src/tokens/tokens.css';
export const COUNTS = 'quality/styles.json';
export async function themes(): Promise<Themes> {
  const read = (name: string) => Bun.file(join(root, `src/tokens/${name}.tokens.json`)).json() as Promise<Group>;
  const [base, light, dark, compact] = await Promise.all([read('base'), read('light'), read('dark'), read('compact')]);
  return { base, light, dark, compact };
}

if (import.meta.main) {
  await Bun.write(join(root, MADE), css(await themes()));
  const paths = [...new Bun.Glob('src/**/*.css').scanSync(root)];
  const files = await Promise.all(paths.map(async (path) => ({ path, text: await Bun.file(join(root, path)).text() })));
  const allowed = Bun.file(join(root, COUNTS));
  const now = counted(files);
  const next = lowered(now, (await allowed.json()) as Counts);
  await Bun.write(allowed, `${JSON.stringify(next, null, 2)}\n`);
}
