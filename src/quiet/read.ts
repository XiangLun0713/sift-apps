import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';
import type { Keyed } from './lineup';
import { renamesIn } from './renames';
import { freeIndent, hasNames, kinds, parts } from './words';

/** A changed line while it is laid out. `mate` is the same line on the other side, and `moved` that it went elsewhere. */
export type Changed = Keyed & { line: Line; file: number; inside: boolean; kind: string; mate?: Changed; moved?: true };
/** Lines that went and the ones that came in their place. */
export type Block = { olds: Changed[]; news: Changed[] };
/** One file as its patch has it. `free` says that the space before a line means nothing in it. */
export type Source = {
  path: string;
  free: boolean;
  names: Map<string, string>;
  items: ({ gap: string } | { same: Line } | Block)[];
  blocks: Block[];
};

const texts = (lines: Line[], not: '+' | '-') => lines.filter((l) => l.type !== not).map((l) => l.text);

function read(f: ChangedFile, file: number) {
  const s: Source = { path: f.path, free: freeIndent(f.path), names: new Map(), items: [], blocks: [] };
  const hunks: Line[][] = [];
  const flat = toLines(f.patch!);
  for (const l of flat) {
    if ('gap' in l) hunks.push([]);
    else hunks.at(-1)?.push(l);
  }
  const known = new Map<Line, { inside: boolean; kind: string }>();
  for (const h of hunks) {
    for (const [not, type] of [
      ['+', '-'],
      ['-', '+'],
    ] as const) {
      const said = kinds(texts(h, not), f.path);
      h.filter((l) => l.type !== not).forEach((l, i) => {
        if (l.type === type) known.set(l, said?.[i] ?? { inside: true, kind: 't'.repeat(l.text.length) });
      });
    }
  }
  let now: Block | null = null;
  for (const l of flat) {
    if ('gap' in l || l.type === ' ') {
      now = null;
      s.items.push('gap' in l ? l : { same: l });
      continue;
    }
    // As in every diff, what went comes first. After what came, a new block starts.
    if (!now || (l.type === '-' && now.news.length)) {
      now = { olds: [], news: [] };
      s.items.push(now);
      s.blocks.push(now);
    }
    const c: Changed = { line: l, file, text: l.text, key: '', ...known.get(l)! };
    (l.type === '-' ? now.olds : now.news).push(c);
  }
  return { s, old: texts(hunks.flat(), '+'), now: texts(hunks.flat(), '-') };
}

/** Reads the files that have a patch, and gives each changed line the key that it is compared by. */
export function readAll(files: ChangedFile[]): Source[] {
  const all = files.map(read);
  const code = all.filter(({ s }) => hasNames(s.path));
  const found = renamesIn(
    code.map(({ s, old, now }) => ({
      old,
      now,
      blocks: s.blocks.map(({ olds, news }) => ({ olds: olds.map((l) => l.text), news: news.map((l) => l.text) })),
    })),
  );
  code.forEach(({ s }, i) => {
    s.names = found[i]!;
  });
  for (const { s } of all) {
    const key = (l: Changed, text: string) => {
      l.key = s.free && !l.inside ? text.trim() : `${text}\0`;
    };
    const renamed = (text: string) =>
      s.names.size
        ? parts(text)
            .map((p) => s.names.get(p.t) ?? p.t)
            .join('')
        : text;
    for (const b of s.blocks) {
      for (const l of b.olds) key(l, renamed(l.text));
      for (const l of b.news) key(l, l.text);
    }
  }
  return all.map(({ s }) => s);
}
