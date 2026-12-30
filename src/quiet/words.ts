import { CODE } from '../mechanical';

/** What stands where on a line. A small reader, not a parser: when it is unsure it says text, and text is never quiet. */
const ends = (path: string) => /\.(\w+)$/.exec(path)?.[1] ?? '';
/** Languages in which the space at the start of a line means nothing. Not Python, YAML or Markdown. */
const BRACES = /^(?:rs|go|java|kts?|swift|c|h|cc|cpp|hpp|cs|scala|php|dart|css|scss|less|json)$/;
/** Languages in which a name can be followed. Not data such as JSON, where a name is what others read. */
const NAMES = /^(?:rs|go|java|kts?|swift|cs|dart|scala)$/;
export const freeIndent = (path: string) => CODE.test(path) || BRACES.test(ends(path));
export const hasNames = (path: string) => CODE.test(path) || NAMES.test(ends(path));

/** `inside` says that the line starts within a text. `kind` has a letter for each of its own: ' ' code, 't' text, 'c' comment. */
export type Kinds = { inside: boolean; kind: string };
/** What may start a text or a comment, and what matters within a text. */
const STARTS = /["'`/]/g;
const ENDS = /["'\\]/g;
type Open = { q: string; n: number };
/** The kinds of the lines of one piece, or null when a text or a comment is still open at its end, so nothing can be trusted. */
export function kinds(lines: string[], path: string): Kinds[] | null {
  const js = CODE.test(path);
  const rust = ends(path) === 'rs';
  const stack: Open[] = [];
  const out = lines.map((l) => {
    const inside = ['`', '"', "'"].includes(stack.at(-1)?.q ?? '');
    // Most lines have nothing in them that starts a text or a comment.
    if (!stack.length && !/["'`/]/.test(l)) return { inside, kind: ' '.repeat(l.length) };
    let kind = '';
    for (let i = 0; i < l.length; i++) {
      const s = stack.at(-1);
      const by = !s ? STARTS : s.q === '"' || s.q === "'" ? ENDS : null;
      if (by) {
        // What is plain goes in one step.
        by.lastIndex = i;
        const to = by.exec(l)?.index ?? l.length;
        kind += (s ? 't' : ' ').repeat(to - i);
        i = to;
        if (i === l.length) break;
      }
      const one = l[i]!;
      const next = l[i + 1];
      if (s?.q === '*') {
        kind += 'c';
        if (one !== '*' || next !== '/') continue;
        kind += 'c';
        i++;
        stack.pop();
      } else if (s && s.q !== '{') {
        if (one === '\\') {
          kind += i + 1 < l.length ? 'tt' : 't';
          i++;
        } else if (s.q === '`' && js && one === '$' && next === '{') {
          kind += 't ';
          i++;
          stack.push({ q: '{', n: 0 });
        } else {
          kind += 't';
          if (one === s.q) stack.pop();
        }
      } else if (one === '/' && next === '/' && l[i - 1] !== ':') {
        kind += 'c'.repeat(l.length - i);
        break;
      } else if (one === '/' && next === '*') {
        kind += 'cc';
        i++;
        stack.push({ q: '*', n: 0 });
      } else if (one === '"' || one === '`' || (one === "'" && !rust)) {
        kind += 't';
        stack.push({ q: one, n: 0 });
      } else if (s && one === '}' && s.n-- === 0) {
        stack.pop();
        kind += 't';
      } else {
        if (s && one === '{') s.n++;
        kind += ' ';
      }
    }
    // Only a template, or a text in Rust, goes on to the next line.
    while (stack.length && ((stack.at(-1)!.q === '"' && !rust) || stack.at(-1)!.q === "'")) stack.pop();
    return { inside, kind };
  });
  return stack.length ? null : out;
}

const PART = /[\p{L}_$][\p{L}\p{N}_$]*|\p{N}[\p{L}\p{N}_.]*|\s+|[<>=!]==?|=>|&&|\|\||[^\s]/gu;
/** The same for a line of plain letters, which most are, and much faster. */
const PLAIN = /[A-Za-z_$][\w$]*|\d[\w.]*|\s+|[<>=!]==?|=>|&&|\|\||[^\s]/g;
// oxlint-disable-next-line no-control-regex -- every sign of plain ASCII
const ASCII = /^[\x00-\x7f]*$/;
/** A word, a number, some space or a mark, and where it starts. */
export type Part = { t: string; at: number };
const known = new Map<string, Part[]>();
/** The same line is asked about many times while a PR is laid out, so the last ones are kept. Do not change the answer. */
export function parts(text: string): Part[] {
  const had = known.get(text);
  if (had) return had;
  // Every sign is in one of them, so where one ends the next begins.
  let at = 0;
  const out: Part[] = [];
  for (const t of text.match(ASCII.test(text) ? PLAIN : PART) ?? []) {
    out.push({ t, at });
    at += t.length;
  }
  if (known.size >= 10_000) known.clear();
  known.set(text, out);
  return out;
}
export const isName = (t: string) => /^[\p{L}_$]/u.test(t);
/** How many letters and digits it has. A bracket on its own has none. */
export function content(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c > 127) return text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    if ((c > 47 && c < 58) || (c > 64 && c < 91) || (c > 96 && c < 123)) n++;
  }
  return n;
}
