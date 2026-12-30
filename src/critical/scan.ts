import { BREAK } from '../mechanical';

/** Languages with `//` and quotes that this can follow. JavaScript has a reader of its own. */
export const FOLLOWS = /\.(?:rs|go|swift|kts?|java|c|h|cc|cpp|hpp|m|mm)$/;
const LETTER = /'(?:\\[^\n]?[^'\n]*|[^\\'\n]{1,2})'/y;
const RAW = /b?r(#*)"/y;
const WORD = /[\w$]/;

/** One line without its comments, and once more without its texts. `within` says that it starts inside a text. */
export type Read = { code: string; bare: string; within: boolean };

/** Reads lines letter by letter. Null when it can't be sure where a text or a comment ends. */
export function scan(path: string, lines: string[]): Read[] | null {
  if (lines.some((l) => BREAK.test(l))) return null;
  const ends = path.slice(path.lastIndexOf('.') + 1);
  const [rust, go] = [ends === 'rs', ends === 'go'];
  const long = /^(?:swift|kts?|java)$/.test(ends);
  // In C a line that ends so takes the next one with it.
  if (/^(?:c|h|cc|cpp|hpp|m|mm)$/.test(ends) && lines.some((l) => /\\\s*$/.test(l))) return null;
  const src = lines.join('\n');
  const out: Read[] = [{ code: '', bare: '', within: false }];
  let i = 0;
  const code = (text: string) => {
    out.at(-1)!.code += text;
    out.at(-1)!.bare += text;
  };
  /** Takes a text up to `end`, over as many lines as it has. */
  const words = (end: number) => {
    src
      .slice(i, end)
      .split('\n')
      .forEach((part, n) => {
        if (n) out.push({ code: '', bare: '', within: true });
        out.at(-1)!.code += part;
        out.at(-1)!.bare += '""';
      });
    i = end;
  };
  while (i < src.length) {
    const c = src[i]!;
    if (c === '\n') {
      out.push({ code: '', bare: '', within: false });
      i++;
    } else if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      const text = src.slice(i, end < 0 ? src.length : end);
      // It may be the end of a comment that starts above, with code after it.
      if (text.includes('*/')) return null;
      i += text.length;
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      // Some languages count how many are open, and some do not.
      if (end < 0 || src.slice(i + 2, end).includes('/*')) return null;
      for (const _ of src.slice(i, end).matchAll(/\n/g)) out.push({ code: '', bare: '', within: false });
      code(' ');
      i = end + 2;
    } else if (c === '*' && src[i + 1] === '/') return null;
    else if (long && src.startsWith('"""', i)) {
      const end = src.indexOf('"""', i + 3);
      if (end < 0) return null;
      words(end + 3);
    } else if (go && c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end < 0) return null;
      words(end + 1);
    } else if (c === '"') {
      let end = i + 1;
      while (end < src.length && src[end] !== '"' && (rust || src[end] !== '\n')) end += src[end] === '\\' ? 2 : 1;
      if (src[end] !== '"') return null;
      // Code can stand inside such a text, with quotes of its own.
      if (long && /\\\(|\$\{/.test(src.slice(i, end))) return null;
      words(end + 1);
    } else if (c === "'") {
      LETTER.lastIndex = i;
      const letter = LETTER.exec(src)?.[0] ?? c;
      code(letter);
      i += letter.length;
    } else {
      RAW.lastIndex = i;
      const raw = rust && (c === 'r' || c === 'b') && !WORD.test(src[i - 1] ?? '') ? RAW.exec(src) : null;
      if (raw) {
        const close = `"${raw[1]}`;
        const end = src.indexOf(close, i + raw[0].length);
        if (end < 0) return null;
        words(end + close.length);
      } else {
        code(c);
        i++;
      }
    }
  }
  return out;
}

/** What stands before a text that opens. */
const BEGINS = /(?:[=(,[{:]|\b(?:return|yield|in|not|and|or|raise|assert))\s*(?:[rbfut]{1,2})?$/i;
/** Few words can follow the end of a text, and any word can follow its start. */
const FOLLOWS_START = /^(?!(?:if|else|in|is|not|and|or|for|as)\b)\w/;
/**
 * Which lines of Python are surely only a comment. A long text can open above the diff, and then its end looks like a
 * start. So each start and each end has to look like one, or the answer is null.
 */
export function pythonComments(lines: string[]): Set<number> | null {
  if (lines.some((l) => BREAK.test(l))) return null;
  const out = new Set<number>();
  let open: string | null = null;
  for (const [n, text] of lines.entries()) {
    if (!open && /^\s*#/.test(text)) {
      out.add(n);
      continue;
    }
    // Newer Python takes quotes of every kind inside the braces of such a text.
    if (/(?<!\w)(?:[ft]r?|r[ft])["']/i.test(text) && text.includes('{') && (text.includes('#') || /"""|'''/.test(text)))
      return null;
    let i = 0;
    while (i < text.length) {
      const c = text[i]!;
      if (open) {
        if (c === '\\') i += 2;
        else if (!text.startsWith(open, i)) i++;
        else {
          if (!text.slice(i + 3).trim() && BEGINS.test(text.slice(0, i))) return null;
          open = null;
          i += 3;
        }
      } else if (c === '#') break;
      else if (c !== '"' && c !== "'") i++;
      else if (text.startsWith(c.repeat(3), i)) {
        if (!FOLLOWS_START.test(text.slice(i + 3)) && !BEGINS.test(text.slice(0, i))) return null;
        open = c.repeat(3);
        i += 3;
      } else {
        let end = i + 1;
        while (end < text.length && text[end] !== c) end += text[end] === '\\' ? 2 : 1;
        if (text[end] !== c) return null;
        i = end + 1;
      }
    }
  }
  return out;
}
