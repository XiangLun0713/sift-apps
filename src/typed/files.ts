import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const LIB = join(root, 'node_modules/typescript/lib');
/** The language that the engine of the plugins has, and nothing of a browser or of Node. */
const START = 'lib.es2024.d.ts';

/** Nobody reads what is said about the language here. Only what is out of date has to be known. */
const bare = (text: string) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (c) => (c.includes('@deprecated') ? '/** @deprecated */' : ''))
    .replace(/^\s*\/\/(?!\/ <reference lib).*$/gm, '')
    .replace(/\n\s*\n/g, '\n');

/** All that the type checker reads, by name. Runs while Sift is built, so the app never looks for a file or on the network. */
export function files(): Record<string, string> {
  const all: Record<string, string> = {
    'plugin.d.ts': readFileSync(join(root, 'src-tauri/plugins/plugin.d.ts'), 'utf8'),
  };
  const add = (name: string) => {
    if (all[name]) return;
    all[name] = bare(readFileSync(join(LIB, name), 'utf8'));
    for (const [, next] of all[name].matchAll(/<reference lib="([\w.]+)"/g)) add(`lib.${next}.d.ts`);
  };
  add(START);
  return all;
}
