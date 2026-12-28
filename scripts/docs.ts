/** Documents that lead nowhere: a link, a heading, a path of this repository or a command that is not there. */
import { dirname, join, normalize } from 'node:path';
import type { Source } from './rules';

/** The words of a release stay as they were, whatever is moved later. */
const KEPT = 'docs/releases/';
const blocks = /^```[\s\S]*?^```/gm;
/** What GitHub calls a heading in an address. */
const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .replaceAll(' ', '-');

/** `has` says whether a file or a folder is there, and `commands` are the scripts of package.json. */
export function lost(files: Source[], has: (path: string) => boolean, commands: string[]): string[] {
  const all = new Map(files.map((f) => [f.path, f.text]));
  const headings = (path: string) =>
    [...(all.get(path) ?? '').replace(blocks, '').matchAll(/^#+ (.+)$/gm)].map((m) => anchor(m[1]!));
  return files
    .filter(({ path }) => path.endsWith('.md') && !path.startsWith(KEPT))
    .flatMap(({ path, text }) => {
      const plain = text.replace(blocks, '');
      const links = [...plain.matchAll(/\]\(([^)\s]+)\)|\b(?:src|srcset|href)="([^"\s]+)"/g)]
        .map((m) => (m[1] ?? m[2])!)
        .filter((to) => !/^[a-z]+:/i.test(to))
        .flatMap((to) => {
          const [file, heading] = to.split('#') as [string, string?];
          const at = file ? normalize(join(dirname(path), file)).replace(/\/$/, '') : path;
          if (!has(at)) return [`links to ${to}, which is not there`];
          return heading && all.has(at) && !headings(at).includes(heading)
            ? [`links to ${to}, but ${at} has no such heading`]
            : [];
        });
      // Only what names a file or folder from the top. A star or <name> stands for many.
      const paths = [...plain.matchAll(/`([\w.@-]+(?:\/[\w.@-]+)*\/?)`/g)]
        .map((m) => m[1]!)
        .filter((p) => p.includes('/') && has(p.split('/')[0]!) && !has(p.replace(/\/$/, '')))
        .map((p) => `names ${p}, which is not there`);
      const runs = [...text.matchAll(/\bbun run ([\w:-]+)/g)]
        .map((m) => m[1]!)
        .filter((c) => !commands.includes(c))
        .map((c) => `says bun run ${c}, which package.json does not have`);
      return [...new Set([...links, ...paths, ...runs])].map((why) => `${path} ${why}`);
    });
}
