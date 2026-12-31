import { cleanScreen, type Screen, screenWords } from '../calm/tools';
import { fromCode as toLayout, toCode as fromLayout } from '../panels/code';
import { cleanName, extrasOf, fromLine, type Shared as Layout } from '../panels/layouts';
import { canTurnOff } from '../panels/parts';
import { PLUGIN, SECTIONS } from '../panels/places';
import { fromCode as toPet, toCode as fromPet } from '../pet/code';
import type { Look } from '../pet/look';
import { fromCode as toTheme, toCode as fromTheme } from '../themes/code';
import type { Look as Theme } from '../themes/look';
import { quickOf, type Times, timesWords, toTimes, weekOf } from '../times/times';
import { isRecord } from './parts';

export const START = 'space1-';
/** Room for a large layout, two looks and a row of drawn pets, and no more. */
export const LONGEST_CODE = 32 << 10;

/**
 * A workspace as it can be given away. A part that is not in it follows the Usual one of whoever adds it. There is no
 * place in it for the name of a repository, or for the code of a plugin.
 */
export type Shared = {
  name: string;
  layout?: Layout;
  /** Names: the plugins that are on, the parts of Sift that are off, and the order. */
  plugins?: { on: string[]; off: string[]; order: string[] };
  /** Whether everything is on screen. */
  tools?: Screen;
  sync?: Times;
  density?: 'comfortable' | 'compact';
  /** How Sift looks when it is light, and when it is dark. */
  looks?: { light: Theme; dark: Theme };
  pets?: { shown: boolean; out: boolean; looks: Look[] };
};

/** Far more than anyone has, and longer than any name of a file. */
const [MANY, LONG] = [100, 120];
const names = (x: unknown) => [
  ...new Set(
    (Array.isArray(x) ? x : [])
      .filter(
        (n): n is string => typeof n === 'string' && !!n.trim() && n.length <= LONG && !/[\p{C}\p{Zl}\p{Zp}]/u.test(n),
      )
      .slice(0, MANY),
  ),
];

export function toCode({ name, layout, plugins, tools, sync, density, looks, pets }: Shared): string {
  const quick = sync && quickOf(sync);
  const plain = {
    n: name,
    l: layout && fromLayout(layout),
    p: plugins,
    k: tools,
    // The week is most of the code, and a quick choice says it in a few words.
    t: sync && {
      by: sync.by,
      quick: sync.quick,
      week: quick?.on && sync.quick ? undefined : sync.week,
      away: sync.away,
      fresh: sync.fresh,
    },
    d: density,
    c: looks && [fromTheme(looks.light), fromTheme(looks.dark)],
    a: pets && { shown: pets.shown, out: pets.out, looks: pets.looks.map(fromPet) },
  };
  let bytes = '';
  for (const b of new TextEncoder().encode(JSON.stringify(plain))) bytes += String.fromCharCode(b);
  return START + btoa(bytes);
}

/** Everything from outside goes through here. A field that Sift does not know is left out, and so is a part it cannot read. */
export function cleanShared(raw: unknown): Shared | null {
  if (!isRecord(raw)) return null;
  const { l, p, k, t, d, c, a } = raw;
  const space: Shared = { name: cleanName(raw.n) || 'Workspace' };
  const layout = typeof l === 'string' && toLayout(l);
  if (layout) space.layout = layout;
  if (isRecord(p))
    space.plugins = {
      on: names(p.on),
      off: names(p.off).filter(canTurnOff),
      order: names(p.order).filter((id) => Object.hasOwn(SECTIONS, id) || id.startsWith(PLUGIN)),
    };
  const tools = cleanScreen(k);
  if (tools) space.tools = tools;
  if (isRecord(t)) {
    const quick = quickOf({ quick: t.quick, week: [] });
    const sync = toTimes({ by: t.by, quick: t.quick, week: t.week ?? weekOf(quick), away: t.away, fresh: t.fresh });
    if (sync && (sync.quick || t.week)) space.sync = sync;
  }
  if (d === 'comfortable' || d === 'compact') space.density = d;
  const [light, dark] = (Array.isArray(c) ? c : []).map((code: unknown) => typeof code === 'string' && toTheme(code));
  if (light && dark && light.for === 'light' && dark.for === 'dark') space.looks = { light, dark };
  if (isRecord(a)) {
    const looks = Array.isArray(a.looks) ? a.looks : [];
    const pets = looks.flatMap((code: unknown) => (typeof code === 'string' && toPet(code)) || []);
    space.pets = { shown: a.shown === true && pets.length > 0, out: a.out === true, looks: pets };
  }
  // One that holds nothing would only be another name for Usual.
  return Object.keys(space).length > 1 ? space : null;
}
/** What a pasted code says before any of it is checked, or null when it cannot be read. It is read as data and never run. */
export function rawOf(text: string): unknown {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > LONGEST_CODE) return null;
  try {
    const bytes = Uint8Array.from(atob(code.slice(START.length)), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}
/** The workspace in a pasted code, or null when it holds none. */
export const fromCode = (text: string): Shared | null => cleanShared(rawOf(text));

/** The plugins it turns on or has a panel of, by id. */
export function pluginsIn({ layout, plugins }: Shared): string[] {
  const panels = layout ? extrasOf(fromLine(layout.line)!).filter((id) => id.startsWith(PLUGIN)) : [];
  return [...new Set([...(plugins?.on ?? []), ...panels.map((id) => id.slice(PLUGIN.length))])];
}
/** So many pets are called by their name, and the others are counted. */
const NAMED = 4;
/** What it holds, one short sentence for each part. */
export function words({ layout, plugins, tools, sync, density, looks, pets }: Shared): string[] {
  const n = plugins?.on.length;
  const [first, ...more] = pets?.looks ?? [];
  const named = more.slice(0, NAMED - 1);
  const rest = more.length - named.length;
  const pet =
    pets?.shown && first
      ? `${[first, ...named].map((p) => p.name).join(', ')}${rest ? ` and ${rest} more` : ''}`
      : 'No pet';
  return [
    layout && `Layout ${layout.name}`,
    plugins && (n ? `${n} ${n === 1 ? 'plugin' : 'plugins'} on` : 'No plugins'),
    tools && screenWords(tools),
    sync && timesWords(sync),
    density && (density === 'compact' ? 'Compact' : 'Comfortable'),
    looks && `Looks ${looks.light.name} and ${looks.dark.name}`,
    pets && `${pet}${pets.shown && pets.out ? ', out on the desktop' : ''}`,
  ].filter((w): w is string => !!w);
}
