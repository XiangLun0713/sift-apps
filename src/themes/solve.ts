import { contrast, light, over } from '../tokens/contrast';
import { type Colours, type Name, NAMES, SIFT } from '../tokens/own';
import { GROUNDS, LEAST, type TextName, TEXTS } from '../tokens/stands';
import { apart, chroma, hue, type Lab, ofHue, toHex, toLab } from './colour';
import { type Look, SHINE, THIN } from './look';

/** What may shine through, from 0 to 1: in the panels, and in the code. */
type Lit = { plain: number; code: number };
/** Code keeps at least 94 % of its own ground. */
const CODE = 0.06;
const litBy = (shine: number): Lit => ({ plain: shine, code: Math.min(shine, CODE) });
/** The grounds of the panels that something can shine through. Everything else is solid. */
const LIT: Partial<Record<Name, keyof Lit>> = { win: 'plain', side: 'plain', src: 'code' };
const alphaOf = (hex: string) => (hex.length > 7 ? Number.parseInt(hex.slice(7), 16) / 255 : 1);
const byte = (n: number) => n.toString(16).padStart(2, '0');
const withAlpha = (hex: string, a: number) => hex.slice(0, 7) + byte(Math.round(a * 255));
/** A ground with this much of it seen through. Rounded so that it is never more. */
export const litGround = (hex: string, shine: number) => (shine ? hex + byte(Math.ceil((1 - shine) * 255)) : hex);

/** How light a ground may be, so that every text can still be read on it, and how much colour it may have. */
const ROOMS: Partial<Record<Name, { dark: number; light: number }>> = {
  win: { dark: 0.32, light: 0.88 },
  side: { dark: 0.32, light: 0.88 },
  src: { dark: 0.3, light: 0.9 },
  raise: { dark: 0.34, light: 0.88 },
  news: { dark: 0.36, light: 0.88 },
  addbg: { dark: 0.33, light: 0.88 },
  delbg: { dark: 0.33, light: 0.88 },
  addn: { dark: 0.37, light: 0.86 },
  deln: { dark: 0.37, light: 0.86 },
  addmark: { dark: 0.47, light: 0.76 },
  delmark: { dark: 0.47, light: 0.76 },
};
const MOST_COLOUR = 0.12;
/** How see-through a colour may be that lies on another. A chosen row has to be seen, and text on it read. */
const THINNESS: Record<string, [least: number, most: number]> = {
  line: [0.05, 0.4],
  hair: [0.02, 0.3],
  hover: [0.02, 0.1],
  sel: [0.05, 0.12],
  key: [0.03, 0.12],
  veil: [0.2, 0.75],
  news: [0.94, 1],
};

/** Green, amber and red mean something, so a theme picks the shade and not the hue. */
const GREEN = { from: 142, to: 168 };
const AMBER = { from: 66, to: 90 };
const RED = { from: 14, to: 34 };
/** `least` is how much colour it needs, and `on` with `off` how far it must be from the ground it marks. */
const MEANS: Partial<Record<Name, { hues: typeof GREEN; least: number; on?: Name; off?: number }>> = {
  low: { hues: GREEN, least: 0.08 },
  med: { hues: AMBER, least: 0.09 },
  high: { hues: RED, least: 0.11 },
  addbg: { hues: GREEN, least: 0.017, on: 'src', off: 0.035 },
  delbg: { hues: RED, least: 0.017, on: 'src', off: 0.035 },
  addn: { hues: GREEN, least: 0.03, on: 'src', off: 0.06 },
  deln: { hues: RED, least: 0.03, on: 'src', off: 0.06 },
  addmark: { hues: GREEN, least: 0.05, on: 'addbg', off: 0.08 },
  delmark: { hues: RED, least: 0.05, on: 'delbg', off: 0.08 },
};
/** How far the three risks must be from each other, and the hues they get when a theme brings them too near. */
export const RISKS_APART = 0.08;
/** The least that anyone sees between two colours. */
const SEEN = 0.02;
const PLAIN_HUES = { low: 156, med: 78, high: 24 };

const toHues = (lab: Lab, { from, to }: typeof GREEN, least: number): Lab => {
  const [h, c] = [hue(lab), chroma(lab)];
  // The nearer end, going round the circle.
  const away = (end: number) => Math.min(Math.abs(h - end), 360 - Math.abs(h - end));
  const next = h >= from && h <= to ? h : away(from) < away(to) ? from : to;
  return next === h && c >= least ? lab : ofHue(lab[0], Math.max(c, least), next);
};

/** Sift's own, moved with the ground or between ground and text. With Sift's own two this gives Sift's own colour. */
function worked(name: Name, own: Colours, c: Colours): string {
  const move = (from: Name): string => {
    const [a, b, d] = [toLab(own[name].slice(0, 7)), toLab(own[from]), toLab(c[from])];
    return toHex([a[0] + d[0] - b[0], a[1] + d[1] - b[1], a[2] + d[2] - b[2]]);
  };
  switch (name) {
    case 'side':
    case 'src':
    case 'raise':
      return move('win');
    case 'news':
      return own.news.replace(/^#.{6}/, move('win'));
    case 'addbg':
    case 'delbg':
    case 'addn':
    case 'deln':
    case 'addmark':
    case 'delmark':
      return move('src');
    case 'mid':
    case 'dim':
    case 'com': {
      const [g, t, x] = [toLab(own.win), toLab(own.ink), toLab(own[name])];
      const part = (x[0] - g[0]) / (t[0] - g[0]);
      const between = (a: Lab, b: Lab) => a.map((n, i) => n + (b[i]! - n) * part) as Lab;
      const [was, now] = [between(g, t), between(toLab(c.win), toLab(c.ink))];
      return toHex(now.map((n, i) => n + x[i]! - was[i]!) as Lab);
    }
    default:
      return own[name];
  }
}

type Theme = Look['for'];
/** What a text stands on, as the solid colours it can turn out to be: with white and with black behind it. */
function under(text: TextName, c: Colours, lit: Lit): string[] {
  const all = GROUNDS[text].flatMap((layers) => {
    const last = layers.at(-1)!;
    const shine = LIT[last] ? lit[LIT[last]!] : 0;
    const base = shine ? ['#000000', '#ffffff'].map((behind) => over(litGround(c[last], shine), behind)) : [c[last]];
    return base.map((b) =>
      layers
        .slice(0, -1)
        .map((n) => c[n])
        .reduceRight((below, top) => over(top, below), b),
    );
  });
  return [...new Set(all)];
}
/**
 * Text is darker than its ground in a light theme, and lighter in a dark one, or a picture could hide it half way. This
 * gives how bright it has to be: at most that in a light theme, and at least that in a dark one.
 */
function bar(grounds: string[], theme: Theme): number {
  const all = grounds.map(light);
  return theme === 'light' ? (Math.min(...all) + 0.05) / LEAST - 0.05 : (Math.max(...all) + 0.05) * LEAST - 0.05;
}
const passes = (text: string, at: number, theme: Theme) => (theme === 'light' ? light(text) <= at : light(text) >= at);
/** These stand on one spot of a colour of its own, so either side will do. */
const EITHER: readonly TextName[] = ['win', 'foundink', 'foundnowink', 'pretendink'];

/** The same colour, as much lighter or darker as it takes, in steps of one percent. */
function mend(hex: string, grounds: string[], theme: Theme): string {
  const at = bar(grounds, theme);
  if (passes(hex, at, theme)) return hex;
  const [l, a, b] = toLab(hex);
  const way = theme === 'light' ? -0.01 : 0.01;
  const step = (n: number) => toHex([l + way * n, a, b]);
  let [not, ok] = [0, Math.ceil((theme === 'light' ? l : 1 - l) / 0.01)];
  if (!passes(step(ok), at, theme)) return theme === 'light' ? '#000000' : '#ffffff';
  while (ok - not > 1) {
    const half = (ok + not) >> 1;
    if (passes(step(half), at, theme)) ok = half;
    else not = half;
  }
  return step(ok);
}

const near = (c: Colours) =>
  apart(c.low, c.med) < RISKS_APART || apart(c.med, c.high) < RISKS_APART || apart(c.low, c.high) < RISKS_APART;

function solved({ for: theme, colours: given }: Look, lit: Lit): Colours {
  const own = SIFT[theme];
  const c = { ...own, ...given };
  const get = (n: Name) => given[n] ?? worked(n, own, c);
  const ground = (n: Name) => {
    const hex = get(n);
    const lab = toLab(hex.slice(0, 7));
    const most = ROOMS[n]![theme];
    const l = theme === 'dark' ? Math.min(lab[0], most) : Math.max(lab[0], most);
    const much = Math.max(1, chroma(lab) / MOST_COLOUR);
    if (l !== lab[0] || much > 1) c[n] = toHex([l, lab[1] / much, lab[2] / much]) + hex.slice(7);
    else c[n] = hex;
  };
  for (const n of ['win', 'side', 'src', 'raise', 'news'] as const) ground(n);
  for (const n of THIN) {
    const [least, most] = THINNESS[n]!;
    c[n] = withAlpha(c[n], Math.max(least, Math.min(most, alphaOf(c[n]))));
  }
  // A chosen row that nobody can tell from the others is no choice.
  if ((['win', 'side', 'raise'] as const).some((g) => contrast(over(c.sel, c[g]), c[g]) < 1.1)) c.sel = own.sel;
  for (const n of ['addbg', 'delbg', 'addn', 'deln', 'addmark', 'delmark'] as const) {
    ground(n);
    const { hues, least, on, off } = MEANS[n]!;
    let lab = toHues(toLab(c[n]), hues, least);
    if (toHex(lab) !== toHex(toLab(c[n]))) c[n] = toHex(lab);
    // More colour, until it can be told from the ground it marks.
    while (apart(c[n], c[on!]) < off! && chroma(lab) < 0.2) {
      lab = ofHue(lab[0], chroma(lab) + 0.01, hue(lab));
      c[n] = toHex(lab);
    }
    // Code on a ground as red or as green as this hides what changed, so the ground gives up its own colour.
    if (on === 'src' && apart(c[n], c.src) < SEEN) c.src = toHex([toLab(c.src)[0], 0, 0]);
  }
  c.ink = mend(c.ink, under('ink', c, lit), theme);
  for (const n of TEXTS) {
    if (n === 'ink') continue;
    c[n] = n === 'win' ? c.win : get(n);
    if (EITHER.includes(n)) {
      const [g] = under(n, c, lit);
      if (n !== 'win' && contrast(c[n], g!) < LEAST)
        c[n] = contrast('#000000', g!) > contrast('#ffffff', g!) ? '#000000' : '#ffffff';
      continue;
    }
    const means = MEANS[n];
    if (means) {
      // Nearly black and nearly white have no room for a hue.
      const [l, ...ab] = toLab(c[n]);
      const lab = toHues([Math.max(0.45, Math.min(0.85, l)), ...ab], means.hues, means.least);
      if (toHex(lab) !== toHex([l, ...ab])) c[n] = toHex(lab);
    }
    c[n] = mend(c[n], under(n, c, lit), theme);
  }
  if (near(c))
    for (const n of ['low', 'med', 'high'] as const)
      c[n] = mend(toHex(ofHue(theme === 'dark' ? 0.72 : 0.52, 0.13, PLAIN_HUES[n])), under(n, c, lit), theme);
  return c;
}

/** Whether every text can be read, and risk still tells three things apart. */
export function holds(c: Colours, theme: Theme, lit: Lit): boolean {
  return (
    !near(c) &&
    TEXTS.every((n) => {
      const grounds = under(n, c, lit);
      return EITHER.includes(n) ? contrast(c[n], grounds[0]!) >= LEAST : passes(c[n], bar(grounds, theme), theme);
    })
  );
}

/** What shines through asks for paler or darker text. It stops where the three risks would lose their colour. */
const LIVELY = 0.09;
const lively = (c: Colours) => [c.low, c.med, c.high].every((x) => chroma(toLab(x)) >= LIVELY);
/** Its colours with so much shining through, in percent, when all of it can still be read. */
function borne(look: Look, percent: number): Colours | null {
  const lit = litBy(percent / 100);
  const c = solved(look, lit);
  return lively(c) && holds(c, look.for, lit) ? c : null;
}
/** How much can shine through this theme, in percent. Worked out with white and with black behind it, never from a picture. */
export function limitOf(look: Look): number {
  let [ok, not] = [0, SHINE + 1];
  while (not - ok > 1) {
    const half = (ok + not) >> 1;
    if (borne(look, half)) ok = half;
    else not = half;
  }
  return ok;
}

export type Solved = {
  colours: Colours;
  /** Those you picked that Sift made lighter, darker or of another hue. */
  changed: Name[];
  shine: Lit;
};
/** A look is never changed in place, so each is worked out once. Sift asks for the one it wears twice before it is open. */
const known = new WeakMap<Look, Solved>();
/** For the look Sift starts in, whose colours were worked out beforehand. A test holds them to what `solve` says. */
export const keep = (look: Look, solved: Solved) => void known.set(look, solved);
/** All the colours of a theme, each of which can be read where it stands. The same theme always gives the same. */
export function solve(look: Look): Solved {
  const before = known.get(look);
  if (before) return before;
  const asked = look.back ? Math.min(look.shine ?? 0, SHINE) : 0;
  // Finding the limit takes several times as long, and most looks ask for less.
  const fits = asked ? borne(look, asked) : null;
  const shine = litBy((asked && !fits ? Math.min(asked, limitOf(look)) : asked) / 100);
  const colours = fits ?? solved(look, shine);
  const changed = NAMES.filter((n) => look.colours[n] && look.colours[n] !== colours[n]);
  const now = { colours, changed, shine };
  known.set(look, now);
  return now;
}
