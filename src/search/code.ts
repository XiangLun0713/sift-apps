import type { ChangedFile, Pr } from '../model';
import { toLines } from '../patch';
import type { LineAt } from '../reading-aids/rows';
import { hasPath, type Query } from './filters';

/** `words` is the whole line, to know it again in the diff. */
export type Spot = { line: LineAt; words: string };
export type Hit = Spot & { pr: Pr; text: string /** Matches in this PR that are not listed. */; more: number };

/** One PR must not push the others out of sight. */
const EACH = 3;
const MOST = 30;
/** How much stands before a match far into a long line. */
const LEAD = 30;

const lowered = new WeakMap<ChangedFile, string>();
/** Looking through the whole patch first is what makes this quick: most files do not hold the text at all. */
function low(f: ChangedFile) {
  let text = lowered.get(f);
  if (text === undefined) {
    text = f.patch?.toLowerCase() ?? '';
    lowered.set(f, text);
  }
  return text;
}

const around = (text: string, at: number) => {
  const start = text.length - text.trimStart().length;
  return at - start > LEAD * 2 ? `… ${text.slice(at - LEAD)}` : text.slice(start);
};

/** The lines that hold this text, in every PR given. Upper and lower case are the same, as in ⌘F. */
export function findCode(prs: Pr[], q: Query): Hit[] {
  const want = q.text.toLowerCase();
  if (want.length < 2) return [];
  const out: Hit[] = [];
  for (const pr of prs) {
    const hits: Hit[] = [];
    let count = 0;
    for (const f of pr.files ?? []) {
      if (!f.patch || !low(f).includes(want) || !hasPath(q, f.path)) continue;
      for (const l of toLines(f.patch)) {
        if ('gap' in l) continue;
        const at = l.text.toLowerCase().indexOf(want);
        if (at < 0) continue;
        count++;
        if (hits.length === EACH) continue;
        const line: LineAt =
          l.type === '-' ? { path: f.path, n: l.old, side: 'old' } : { path: f.path, n: l.new, side: 'new' };
        hits.push({ pr, line, words: l.text.trim(), text: around(l.text, at), more: 0 });
      }
    }
    const last = hits.at(-1);
    if (last) last.more = count - hits.length;
    out.push(...hits);
    if (out.length >= MOST) break;
  }
  return out;
}
