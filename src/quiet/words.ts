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
type Open = { q: string; n: number };
/** The kinds of the lines of one piece, or null when a text or a comment is still open at its end, so nothing can be trusted. */
export function kinds(lines: string[], path: string): Kinds[] | null {
  const js = CODE.test(path);
  const rust = ends(path) === 'rs';
  const stack: Open[] = [];
  const out = lines.map((l) => {
    const inside = ['`', '"', "'"].includes(stack.at(-1)?.q ?? '');
    let kind = '';
    for (let i = 0; i < l.length; i++) {
      const s = stack.at(-1);
      const two = l.slice(i, i + 2);
      if (s?.q === '*') {
        kind += 'c';
        if (two !== '*/') continue;
        kind += 'c';
        i++;
        stack.pop();
      } else if (s && s.q !== '{') {
        if (l[i] === '\\') {
          kind += i + 1 < l.length ? 'tt' : 't';
          i++;
        } else if (s.q === '`' && js && two === '${') {
          kind += 't ';
          i++;
          stack.push({ q: '{', n: 0 });
        } else {
          kind += 't';
          if (l[i] === s.q) stack.pop();
        }
      } else if (two === '//' && l[i - 1] !== ':') {
        kind += 'c'.repeat(l.length - i);
        break;
      } else if (two === '/*') {
        kind += 'cc';
        i++;
        stack.push({ q: '*', n: 0 });
      } else if (l[i] === '"' || l[i] === '`' || (l[i] === "'" && !rust)) {
        kind += 't';
        stack.push({ q: l[i]!, n: 0 });
      } else if (s && l[i] === '}' && s.n-- === 0) {
        stack.pop();
        kind += 't';
      } else {
        if (s && l[i] === '{') s.n++;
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
/** A word, a number, some space or a mark, and where it starts. */
export type Part = { t: string; at: number };
export const parts = (text: string): Part[] => [...text.matchAll(PART)].map((m) => ({ t: m[0], at: m.index }));
export const isName = (t: string) => /^[\p{L}_$]/u.test(t);
/** How many letters and digits it has. A bracket on its own has none. */
export const content = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
