import type { Section } from '../shell/slots';
import { TERMINAL } from '../terminal/place';

/** The section with the log of a check. It stands at the bottom for as long as you have a log open, unless you gave it a place. */
export const LOG = 'panels/log';
export const COMMENTS = 'panels/comments';
/** In front of the name of a plugin, in the id of its panel. */
export const PLUGIN = 'plugins/';
/** In front of the name of a plugin that came with Sift once. No file of yours can have it in its name, so none can pass for one. */
export const SHIPPED = 'sift/';
/** What a plugin is called, from the id of its panel. */
export const pluginName = (id: string) =>
  id.slice(PLUGIN.length + (id.startsWith(PLUGIN + SHIPPED) ? SHIPPED.length : 0));
/** The sections of Sift itself that can stand in a place of their own, and what their panel is called. A layout from someone else is checked against it. */
export const SECTIONS: Record<string, string> = {
  [LOG]: 'Check log',
  [COMMENTS]: 'Comments',
  'panels/pictures': 'Pictures',
  'clash/clashes': 'Clashes',
  'after/merge': 'After the merge',
  'own/nudge': 'Nudge',
  'judgement/found': 'Found by your scripts',
  'reading-aids/uses': 'Who else uses it',
  'reading-aids/guards': 'Guarded lines',
  [TERMINAL]: 'Terminal',
  'service/said': 'Your own service',
};

/** Your order, with each section you have never moved behind the one it follows by default. */
export function lineUp(ids: string[], order: string[]): string[] {
  const all = [...order];
  ids.forEach((id, i) => {
    if (!all.includes(id)) all.splice(i ? all.indexOf(ids[i - 1]!) + 1 : 0, 0, id);
  });
  return all;
}

/** Keeps the place of the sections this PR does not have. */
export function moveBeside(order: string[], id: string, to: string, below: boolean): string[] {
  const rest = order.filter((x) => x !== id);
  rest.splice(rest.indexOf(to) + (below ? 1 : 0), 0, id);
  return rest;
}

/** Puts one of these at another place among them. Everything else in the order stays where it is. */
export function moveAmong(order: string[], ids: string[], id: string, to: number): string[] {
  const next = ids.filter((x) => x !== id);
  next.splice(to, 0, id);
  let i = 0;
  return order.map((x) => (ids.includes(x) ? next[i++]! : x));
}

/** The sections that stand folded in the brief: all but those that have a place of their own or are hidden. */
export const inBrief = (sections: Section[], order: string[], elsewhere: string[]) =>
  lineUp(
    sections.map((s) => s.id),
    order,
  ).flatMap((id) => sections.filter((s) => s.id === id && !elsewhere.includes(id)));
