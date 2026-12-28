import type { PluginPlace } from '../api';

/** The places a plugin can fill, in the words of its page. */
const NAMES: Record<PluginPlace, string> = {
  panel: 'a panel of its own',
  list: 'the list',
  code: 'the code',
  brief: 'the brief',
  comments: 'the comments',
  log: 'the check log',
};
export function fillsWords(fills: PluginPlace[]): string {
  const names = (Object.keys(NAMES) as PluginPlace[]).filter((p) => fills.includes(p)).map((p) => NAMES[p]);
  const last = names.pop();
  return `Shows in ${names.length ? `${names.join(', ')} and ${last}` : last}`;
}
/** Over what it would show there. */
export const HEADS: Record<PluginPlace, string> = {
  panel: 'In its own panel',
  list: 'In the list',
  code: 'In the code',
  brief: 'At the end of the brief',
  comments: 'At the end of the comments',
  log: 'Under the check log',
};
