import type { ChangedFile } from '../model';
import { type Changed, defines, indentOf, isProse, isTest, type Run } from './lines';

/** Whole functions and types that this PR takes out. `heads` are their first lines, `lines` all that stands below. */
export type Went = { heads: Changed[]; lines: ReadonlySet<Changed> };

const NAMED =
  /\b(?:function\*?|class|interface|type|enum|struct|trait|fn|func|fun|def|mod|namespace|const)\s+([\p{L}_$][\p{L}\p{N}_$]*)/u;
/** Long enough to be known again at another place. */
const tells = (text: string) => (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 10;

/**
 * What nobody can call any more needs no look at each of its lines: the first one says that it went away. It has to be
 * certain, because a check could go away with it. So nothing new stands beside it, nothing in the diff still names it, and none of
 * its lines comes back, which would mean that it was written again in another way.
 */
export function wentAway(runs: Map<ChangedFile, Run[]>): Map<ChangedFile, Went> {
  const names = new Set<string>();
  const texts = new Set<string>();
  // Lines that stay count as well: one that still calls it can now call something else.
  for (const { patch } of runs.keys())
    for (const line of (patch ?? '').split('\n').filter((l) => l[0] === '+' || l[0] === ' ')) {
      for (const [name] of line.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)) names.add(name);
      if (line[0] === '+') texts.add(line.slice(1).trim());
    }
  const blind = [...runs.keys()].some((f) => !f.patch && f.add);
  const out = new Map<ChangedFile, Went>();
  for (const [f, all] of runs) {
    const heads: Changed[] = [];
    const lines = new Set<Changed>();
    out.set(f, { heads, lines });
    if (blind || isProse(f.path) || isTest(f.path)) continue;
    for (const run of all) {
      if (run.some((c) => !c.gone && c.code)) continue;
      const gone = run.filter((c) => c.gone && c.line.text.trim());
      for (let i = 0; i < gone.length; i++) {
        const head = gone[i]!;
        const name = defines(head.code) && NAMED.exec(head.bare)?.[1];
        if (!name) continue;
        const deep = indentOf(head.line.text);
        let end = i + 1;
        while (end < gone.length && indentOf(gone[end]!.line.text) > deep) end++;
        const closed = end < gone.length && /^[)}\]]+[;,]?$/.test(gone[end]!.line.text.trim());
        // Without its last line, only a part of it went away.
        if (!closed && !/\.pyi?$/.test(f.path)) continue;
        const body = gone.slice(i + 1, closed ? end + 1 : end);
        if (!names.has(name) && !body.some((c) => tells(c.line.text) && texts.has(c.line.text.trim()))) {
          heads.push(head);
          for (const c of body) lines.add(c);
        }
        i = end - (closed ? 0 : 1);
      }
    }
  }
  return out;
}
