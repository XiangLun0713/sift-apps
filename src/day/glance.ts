import { minutes } from '../focus';
import type { Item, Known, Sort } from '../groups';
import type { ChangedFile, Pr } from '../model';
import { type Kind, kindOf } from '../risk';

/** Folders that say nothing about what is inside. */
const PLAIN = /^(src|source|apps?|packages?|libs?|modules?|features?|crates)$/i;
const NAMES: Record<Exclude<Kind, 'code'>, string> = { doc: 'docs', test: 'tests', generated: 'generated files' };

const areaOf = (path: string) => {
  const parts = path.split('/');
  return parts.slice(0, -1).find((folder) => !PLAIN.test(folder)) ?? parts.at(-1)!;
};
function areas(files: ChangedFile[]): string {
  const code = files.filter((f) => kindOf(f.path) === 'code');
  if (!code.length) return [...new Set(files.map((f) => NAMES[kindOf(f.path) as keyof typeof NAMES]))].join(', ');
  const lines = new Map<string, number>();
  for (const f of code) lines.set(areaOf(f.path), (lines.get(areaOf(f.path)) ?? 0) + f.add + f.del);
  const [most, ...rest] = [...lines].sort(([, a], [, b]) => b - a).map(([name]) => name);
  return rest.length ? `${most} and ${rest.length} more` : most!;
}

// The list draws again on every key, and a PR can have hundreds of files.
const known = new WeakMap<Pr[], string>();
/** What a PR or a stack touches: the reasons it is high risk, or else the folder with most of its code. */
export function touches(prs: Pr[]): string {
  const before = known.get(prs);
  if (before !== undefined) return before;
  // The row says the size in minutes, so that reason is left out.
  const why = prs.flatMap((p) =>
    p.risk === 'high' ? p.why.filter((w) => !/^\d+ lines of shipped code$/.test(w)) : [],
  );
  const files = prs.flatMap((p) => p.files ?? []);
  const said = why.length ? [...new Set(why)].join(', ') : files.length ? areas(files) : '';
  known.set(prs, said);
  return said;
}

export const time = (i: Item) => i.prs.reduce((sum, p) => sum + minutes(p), 0);
/** What a row says last. In a sort that needs a number of its own, that is the number. */
export function aboutOf(i: Item, sort: Sort, { unblocks, sure }: Known) {
  if (sort === 'unblocks' && unblocks[i.id]) return `unblocks ${unblocks[i.id]}`;
  if (sort === 'unsure' && sure?.[i.id] !== undefined) return `${Math.round(sure[i.id]! * 100)}% sure`;
  return touches(i.prs);
}
