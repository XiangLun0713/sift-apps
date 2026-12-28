import type { Made } from '../typed/checker';

/**
 * What the type checker found in a plugin, each with its line. Sift keeps the formatted text, so one that is not
 * formatted is wrong too: what a maintainer reads must be exactly what others get.
 */
export function strictFaults(text: string, { faults, source }: Pick<Made, 'faults' | 'source'>): string[] {
  if (faults.length)
    return faults.map((f) => `line ${text.slice(0, f.from).split('\n').length}: ${f.text.replace(/\.$/, '')}`);
  if (source === text) return [];
  const kept = source.split('\n');
  const at = text.split('\n').findIndex((l, i) => l !== kept[i]);
  return [`line ${(at < 0 ? text.split('\n').length : at) + 1}: this is not as Sift formats it`];
}
