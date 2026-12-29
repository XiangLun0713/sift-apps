import { closes, CODE, tidy, type Token } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Changed, defines, indentOf, indentsCount, isProse, isTest, type Run } from './lines';

/** Code that is still there as it was: only its layout is new, or it moved as a whole. */
export type Still = Map<Changed, 'only layout' | 'only moved'>;

/** Space beside a tag or a brace can be text that people see. */
const edge = (p: Token | undefined, q: Token) => /^[>}]$/.test(p?.text ?? '') || /^[<{]$/.test(q.text);
function sameTokens(a: Token[], b: Token[], jsx: boolean): boolean {
  const [x, y] = [tidy(a), tidy(b)];
  return (
    x.length === y.length &&
    x.every((t, i) => {
      const u = y[i]!;
      if (t.text !== u.text || t.kind !== u.kind) return false;
      // Where a line ends decides what these belong to.
      if (/^(?:\+\+|--)$/.test(t.text) && t.first !== u.first) return false;
      return !jsx || closes(t) || !edge(x[i - 1], t) || (t.gap === u.gap && t.first === u.first);
    })
  );
}

function layout(f: ChangedFile, run: Run): boolean {
  const [was, is] = [run.filter((c) => c.gone && c.code), run.filter((c) => !c.gone && c.code)];
  if (!was.length || !is.length || indentsCount(f.path)) return false;
  if (CODE.test(f.path)) {
    if ([...was, ...is].some((c) => !c.tokens)) return false;
    return sameTokens(
      was.flatMap((c) => c.tokens!),
      is.flatMap((c) => c.tokens!),
      /x$/.test(f.path),
    );
  }
  // Without a reader for the language, a text over more than one line could hide in it.
  return (
    !run.some((c) => /["'`]/.test(c.line.text)) &&
    was.map((c) => c.code).join('\n') === is.map((c) => c.code).join('\n')
  );
}

/** The shortest piece that counts as moved. A shorter one can come back by chance. */
const SHORT = 5;
const TAG = /^\s*(?:@|#!?\[)/;
/** Whole functions, types and classes that stand by themselves, with what is written on top of them. */
function wholes(lines: Changed[]): Changed[][] {
  const out: Changed[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i]!;
    if (!first.code || indentOf(first.line.text) || !defines(first.code)) continue;
    let end = i + 1;
    while (end < lines.length && (!lines[end]!.line.text.trim() || indentOf(lines[end]!.line.text))) end++;
    if (end >= lines.length || !/^[)}\]]+[;,]?$/.test(lines[end]!.line.text)) continue;
    let from = i;
    while (from > 0 && TAG.test(lines[from - 1]!.line.text)) from--;
    // What stands on top of it stays behind, or waits for it at the new place.
    if (end - from + 1 >= SHORT && !TAG.test(lines[from]!.above ?? '')) out.push(lines.slice(from, end + 1));
    i = end;
  }
  return out;
}

/** `runs` are those of the whole PR, because code moves between files. */
export function stillThere(runs: Map<ChangedFile, Run[]>): Still {
  const out: Still = new Map();
  const places = new Map<string, { gone: Changed[][]; come: Changed[][] }>();
  for (const [f, all] of runs) {
    if (isProse(f.path)) continue;
    for (const run of all) {
      if (layout(f, run)) for (const c of run) if (c.code) out.set(c, 'only layout');
      if (indentsCount(f.path)) continue;
      for (const gone of [true, false])
        for (const whole of wholes(run.filter((c) => c.gone === gone))) {
          // Code that comes in from a test was never in the product.
          const kind = `${isTest(f.path)} ${f.path.slice(f.path.lastIndexOf('.'))}`;
          const key = `${kind}\n${whole.map((c) => c.line.text).join('\n')}`;
          const at = places.get(key) ?? { gone: [], come: [] };
          at[gone ? 'gone' : 'come'].push(whole);
          places.set(key, at);
        }
    }
  }
  for (const { gone, come } of places.values())
    if (gone.length === come.length) for (const c of [...gone, ...come].flat()) out.set(c, 'only moved');
  return out;
}
