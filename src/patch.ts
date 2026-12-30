export type Line = {
  type: ' ' | '+' | '-';
  old: number;
  new: number;
  text: string;
  /** The words of the line that it replaces, or that replaces it. */
  beside?: string;
  at: number;
};
/** A gap may say which new-side lines it hides; `end` is the one after the last change, and its `to` is null until the file is read. An `extra` row is not part of the patch. */
export type Row =
  | { gap: string; from?: number; to?: number | null; end?: boolean }
  | ({ left: Line | null; right: Line | null; at: number; extra?: boolean } & Said);
/**
 * Why a changed line needs no reading: it went `to` another place or came `from` one, stands further in or out, only got
 * another `name`, did so `again`, is `blank`, or is the `same` as the line it takes the place of.
 */
export type Quiet = 'to' | 'from' | 'indent' | 'name' | 'again' | 'blank' | 'same';
/** A line somewhere else in the PR. */
export type Mate = { path: string; line: Line };
/** What the rules in `src/quiet/` say of a row. Its `mate` is where the line was, or where it went. */
type Said = { quiet?: Quiet; mate?: Mate; notes?: RowNote[] };
/** A short fact above a line, and where it leads. */
export type RowNote = { text: string; to?: { path: string; at: number } };

const word = (c: string | undefined) => c !== undefined && /[\w$]/.test(c);

/** The part of a changed line that differs from the one beside it. Asked only for lines that are drawn, because most never are. */
export function markOf({ text: a, beside: b }: Line): [number, number] | undefined {
  if (b === undefined) return undefined;
  const max = Math.min(a.length, b.length);
  let i = 0;
  let j = 0;
  while (i < max && a[i] === b[i]) i++;
  while (j < max - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  while (i > 0 && word(a[i - 1]) && (word(a[i]) || word(b[i]))) i--;
  while (j > 0 && word(a[a.length - j]) && (word(a[a.length - j - 1]) || word(b[b.length - j - 1]))) j--;
  const same = a.slice(0, i).trim().length + a.slice(a.length - j).trim().length;
  const changed = a.slice(i, a.length - j) + b.slice(i, b.length - j);
  if (!changed.trim() || !same || same < Math.max(a.trim().length, b.trim().length) * 0.35) return undefined;
  return [i, a.length - j];
}

/** Sets two lines beside each other, so that each shows what differs. */
export function markPair(x: Line, y: Line) {
  x.beside = y.text;
  y.beside = x.text;
}

/** The lines of a patch, with a gap where each part starts. `at` is the place in the patch, from 0 to 1. */
export function toLines(patch: string): (Line | { gap: string })[] {
  const out: (Line | { gap: string })[] = [];
  const lines = patch.split('\n');
  let o = 0;
  let n = 0;
  lines.forEach((l, i) => {
    const hunk = l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/);
    if (hunk) {
      o = Number(hunk[1]) - 1;
      n = Number(hunk[2]) - 1;
      out.push({ gap: hunk[3]!.trim() || '…' });
      return;
    }
    if (l[0] === '\\') return;
    const type = l[0] === '+' || l[0] === '-' ? l[0] : ' ';
    if (type !== '+') o++;
    if (type !== '-') n++;
    out.push({ type, old: o, new: n, text: l.slice(1), at: i / lines.length });
  });
  return out;
}

/** Puts removed lines beside the added ones that replace them. */
export function pairUp(lines: (Line | { gap: string })[]): Row[] {
  const rows: Row[] = [];
  let left: Line[] = [];
  let right: Line[] = [];
  const flush = () => {
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
      markPair(left[i]!, right[i]!);
    }
    for (let i = 0; i < Math.max(left.length, right.length); i++)
      rows.push({ left: left[i] ?? null, right: right[i] ?? null, at: (right[i] ?? left[i])!.at });
    left = [];
    right = [];
  };
  for (const line of lines) {
    if ('gap' in line) {
      flush();
      rows.push(line);
    } else if (line.type === '-') {
      if (right.length) flush();
      left.push(line);
    } else if (line.type === '+') right.push(line);
    else {
      flush();
      rows.push({ left: line, right: line, at: line.at });
    }
  }
  flush();
  return rows;
}

export const toRows = (patch: string): Row[] => pairUp(toLines(patch));

const TOKEN =
  /(\/\/.*$|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|\b(import|from|export|const|let|var|function|return|if|else|for|while|new|class|extends|type|interface|async|await|throw|try|catch|finally|private|public|internal|override|val|fun|when|is|as|in|of|null|true|false|undefined|this|guard|defer|static)\b|\b(\d[\d_.]*)\b/g;
export type Token = { text: string; kind: '' | 'k1' | 'k2' | 'k3' | 'k4' };

export function tokens(text: string): Token[] {
  if (/^\s*(\/\/|\/\*|\*)/.test(text)) return [{ text, kind: 'k3' }];
  const out: Token[] = [];
  let i = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > i) out.push({ text: text.slice(i, m.index), kind: '' });
    out.push({ text: m[0], kind: m[1] ? 'k3' : m[2] ? 'k2' : m[3] ? 'k1' : 'k4' });
    i = m.index + m[0].length;
  }
  if (i < text.length) out.push({ text: text.slice(i), kind: '' });
  return out;
}
