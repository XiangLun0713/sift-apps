/** Checks the entries of the page What's new. Run by itself, it gives those of the next version the number in package.json. */
import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { KEYS } from '../src/keys';
import { KINDS } from '../src/news/read';
import type { Source } from './rules';

const DIR = 'src/news';
const LONGEST = 160;
const ENTRY = /^src\/news\/([^/]+)\/[^/]+\.json$/;

function faults(text: string): string[] {
  let entry: Record<string, unknown>;
  try {
    entry = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return ['is not JSON'];
  }
  const { kind, what, where = '', key, ...rest } = entry;
  const words = `${what} ${where}`;
  return [
    ...(Object.hasOwn(KINDS, String(kind)) ? [] : [`needs a kind: ${Object.keys(KINDS).join(', ')}`]),
    ...(typeof what === 'string' && /^\S.*\.$/.test(what) ? [] : ['needs a sentence in "what", with a full stop']),
    ...(typeof where === 'string' ? [] : ['has a "where" that is not text']),
    ...(words.length > LONGEST ? [`is longer than ${LONGEST} letters`] : []),
    ...(/https?:|www\.|#\d|@\w/i.test(words) ? ['holds a link, a pull request or the name of a person'] : []),
    ...(key === undefined || Object.hasOwn(KEYS, String(key)) ? [] : [`names a key that src/keys.ts does not have`]),
    ...Object.keys(rest).map((k) => `has "${k}", which nothing shows`),
  ];
}

/** `version` is the one in package.json. It has entries of its own once the ones for the next version were moved. */
export function news(files: Source[], version: string): string[] {
  const entries = files.filter((f) => ENTRY.test(f.path));
  return [
    ...entries.flatMap(({ path, text }) => faults(text).map((why) => `${path} ${why}`)),
    ...(entries.some((f) => ENTRY.exec(f.path)![1] === version)
      ? []
      : [`${DIR} has nothing for ${version}. Run: bun scripts/news.ts`]),
  ];
}

/** Gives the entries of the next version their number, and says how many there were. */
export function release(version: string, dir: string): number {
  const to = join(dir, version);
  if (existsSync(to)) throw new Error(`${version} has its entries already. Raise the version in package.json first`);
  const entries = readdirSync(join(dir, 'next')).filter((f) => f.endsWith('.json'));
  if (!entries.length) throw new Error('There is no entry for the next version');
  mkdirSync(to);
  for (const f of entries) renameSync(join(dir, 'next', f), join(to, f));
  return entries.length;
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const { version } = (await Bun.file(join(root, 'package.json')).json()) as { version: string };
  console.log(`${release(version, join(root, DIR))} entries are now those of ${version}`);
}
