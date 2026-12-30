import guide from '../../docs/setup.md' with { type: 'text' };
import { cleanShared as cleanLayout, extrasOf, fromLine, toBrief, toLine } from '../panels/layouts';
import { PLUGIN, SECTIONS } from '../panels/places';
import { cleanShared, rawOf, type Shared } from '../spaces/code';
import { isRecord } from '../spaces/parts';
import { TERMINAL } from '../terminal/place';

/** What you give to an AI. The guide goes along, so it fits this version, and the AI has nothing to look up. */
export const PROMPT = `Help me set up Sift, a Mac app for reviewing pull requests. Follow this guide.\n\n${guide}`;

/** The parts an AI may set, by their letter in a code. */
const MAY = {
  l: ['layout', 'Layout'],
  t: ['sync', 'Times'],
  d: ['density', 'Density'],
  c: ['looks', 'Looks'],
} as const;
/** What a code may never set, by the names one could try. Sift reads none of them. This is only to tell you. */
const NEVER: [RegExp, string][] = [
  [/^p$|plugin/i, 'Plugins and parts of Sift'],
  [/^a$|pet/i, 'The pet'],
  [/^k$|pin|tool/i, 'What is on screen'],
  [/repo/i, 'Repositories'],
  [/owner|^org/i, 'Owners'],
  [/claude|reading|^ai$|codex|gemini|grok|service/i, 'AI services'],
  [/terminal|shell/i, 'The terminal'],
  [/door|mcp|agent|session/i, 'AI services'],
];
const nameOf = (key: string) => NEVER.find(([find]) => find.test(key))?.[1] ?? 'Something Sift does not know';

export type Setup = {
  /** Only a layout, times, density and looks. Null when the code has none of them. */
  space: Shared | null;
  /** What was in the code and will not be set, by name. */
  dropped: string[];
  /** Parts that may be set, but cannot be read. */
  broken: string[];
};

/** A layout without the terminal, without plugins and without panels that Sift does not have. */
function plainLayout(layout: NonNullable<Shared['layout']>, dropped: string[]) {
  const l = fromLine(layout.line)!;
  const out = extrasOf(l).filter((id) => id === TERMINAL || !Object.hasOwn(SECTIONS, id));
  for (const id of out) dropped.push(id === TERMINAL ? 'The terminal' : nameOf(id.startsWith(PLUGIN) ? 'plugin' : ''));
  return cleanLayout({ ...layout, line: toLine(out.reduce(toBrief, l)) })!;
}

/** What someone's AI made, or null when it is no code at all. It is the code of a workspace, of which only a few parts count. */
export function readSetup(text: string): Setup | null {
  const raw = rawOf(text);
  if (!isRecord(raw)) return null;
  const all = cleanShared(raw);
  const dropped = Object.keys(raw)
    .filter((k) => k !== 'n' && !Object.hasOwn(MAY, k))
    .map(nameOf);
  const broken: string[] = [];
  const space: Shared = { name: all?.name ?? '' };
  for (const [key, [part, name]] of Object.entries(MAY)) {
    if (raw[key] === undefined) continue;
    if (all?.[part]) Object.assign(space, { [part]: all[part] });
    else broken.push(name);
  }
  if (space.layout) space.layout = plainLayout(space.layout, dropped);
  return { space: Object.keys(space).length > 1 ? space : null, dropped: [...new Set(dropped)], broken };
}
