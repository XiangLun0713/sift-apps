import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KeyId } from '../keys';

export const KINDS = { new: 'New', better: 'Better', fixed: 'Fixed' };
export type Entry = {
  kind: keyof typeof KINDS;
  /** What you can do now, in a sentence. */
  what: string;
  /** Where to find it. */
  where?: string;
  /** Shown as the key you have for it now. */
  key?: KeyId;
};
/** `next` is what no release has yet. */
export type Release = { version: string; entries: Entry[] };

const later = (a: string, b: string) =>
  a === 'next' ? -1 : b === 'next' ? 1 : b.localeCompare(a, 'en', { numeric: true });

/**
 * Puts the files beside this one together, the newest release first. Runs while Sift is built, so the files themselves
 * are not in the app.
 */
export function releases(from = import.meta.dir): Release[] {
  const order = Object.keys(KINDS);
  return readdirSync(from, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map(({ name }) => ({
      version: name,
      entries: readdirSync(join(from, name))
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(from, name, f), 'utf8')) as Entry)
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)),
    }))
    .filter((r) => r.entries.length)
    .sort((a, b) => later(a.version, b.version));
}
export const howMany = () => releases().reduce((n, r) => n + r.entries.length, 0);
