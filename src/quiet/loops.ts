import type { Row, RowNote } from '../patch';
import { madeIn } from '../reading-aids/names';
import { content } from './words';

export type Full = Exclude<Row, { gap: string }>;
export const full = (r: Row | undefined): r is Full => !!r && !('gap' in r);
export const put = (r: Full, note: RowNote) => {
  (r.notes ??= []).push(note);
};
export const span = (a: number, b: number) => (a === b ? `line ${a}` : `lines ${a} to ${b}`);

const LOOP = /^\s*(?:for|while|loop)\b/;
const CALL = /([\p{L}_$][\p{L}\p{N}_$]*)\s*\(/gu;
const deep = (text: string) => /^\s*/.exec(text)![0].length;

/** The rows below this one that stand further in, as far as the diff shows them. */
function within(rows: Row[], from: number): Full[] {
  const at = deep((rows[from] as Full).right!.text);
  const out: Full[] = [];
  for (const x of rows.slice(from + 1)) {
    if (!full(x)) break;
    if (!x.right?.text.trim()) continue;
    if (deep(x.right.text) <= at) break;
    out.push(x);
  }
  return out;
}

/**
 * Code that was here before, and that a new loop now goes round, or that moved into a function which the loop calls. What
 * it does may happen more than once, so moved code is not quiet there: that it is the same line says too little.
 */
export function sayLoops(path: string, rows: Row[]) {
  rows.forEach((r, i) => {
    if (!full(r) || r.quiet || r.right?.type !== '+' || !LOOP.test(r.right.text)) return;
    if (r.left && LOOP.test(r.left.text)) return;
    const body = within(rows, i);
    const inner = body
      .filter((x) => x.quiet === 'indent' && deep(x.right!.text) > deep(x.left!.text) && content(x.right!.text))
      .map((x) => x.right!.new);
    if (inner.length) {
      const lines = inner.length === 1 ? '1 older line is' : `${inner.length} older lines are`;
      put(r, { text: `${lines} now inside this loop: ${span(inner[0]!, inner.at(-1)!)}` });
    }
    const called = new Set(body.flatMap((x) => [...x.right!.text.matchAll(CALL)].map((m) => m[1]!)));
    rows.forEach((d, j) => {
      const name = full(d) && d.right?.type === '+' && !d.quiet && madeIn(d.right.text);
      if (!name || !called.has(name)) return;
      const moved = within(rows, j).filter((x) => x.quiet && x.right?.type === '+' && content(x.right.text));
      if (!moved.length) return;
      for (const x of moved) delete x.quiet;
      const lines = moved.length === 1 ? '1 older line now runs' : `${moved.length} older lines now run`;
      const [a, b] = [moved[0]!.right!.new, moved.at(-1)!.right!.new];
      put(r, { text: `${lines} in this loop, through ${name}: ${span(a, b)}`, to: { path, at: moved[0]!.at } });
    });
  });
}
