import { BREAK } from '../mechanical';

/** Languages with `//` and quotes that this can follow. JavaScript has a reader of its own. */
export const FOLLOWS = /\.(?:rs|go|swift|kts?|java|c|h|cc|cpp|hpp|m|mm)$/;
const LETTER = /'(?:\\[^\n]?[^'\n]*|[^\\'\n]{1,2})'/y;
const RAW = /b?r(#*)"/y;
const WORD = /[\w$]/;

/** One line without its comments, and once more without its texts. `within` says that it starts inside a text. */
export type Read = { code: string; bare: string; within: boolean; doc?: boolean };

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

/** What stands before a text that opens, and what stands before one that ends can't look like this. */
const BEGINS = /(?:^|[=(,[{:]|\b(?:return|yield|in|not|and|or|raise|assert))\s*$/;
/**
 * The same for Python. Null when it can't be sure where a text starts. A long text can
 * open above the diff.
 */
export function python(lines: string[]): Read[] | null {
  if (lines.some((l) => BREAK.test(l))) return null;
  const out: Read[] = [];
  let open: { by: string; doc: boolean } | null = null;
  let seen = false;
  let above = '';
  for (const text of lines) {
    const r: Read = { code: '', bare: '', within: !!open };
    let doc: boolean = !!open?.doc;
    let i = 0;
    while (i < text.length) {
      if (open) {
        let end = i;
        // A quote behind such a mark is a part of the text.
        while (end < text.length && !text.startsWith(open.by, end)) end += text[end] === '\\' ? 2 : 1;
        const ends = end < text.length;
        const to = ends ? end + 3 : text.length;
        r.code += text.slice(i, to);
        r.bare += '""';
        i = to;
        if (ends) open = null;
        continue;
      }
      const c = text[i]!;
      if (c === '#') break;
      if (c !== '"' && c !== "'") {
        r.code += c;
        r.bare += c;
        i++;
        continue;
      }
      const by = c.repeat(3);
      if (text.startsWith(by, i)) {
        const before = text.slice(0, i).replace(/(?<![\w])[rbfuRBFU]{1,2}$/, '');
        const described = !before.trim() && (/:\s*$/.test(above) || !above);
        // The first one in the diff may as well be the end of a text that opens above it. No word can follow an end.
        const begins =
          /\w/.test(text[i + 3] ?? '') || (before.trim() ? BEGINS.test(before) : /[:=([{,]\s*$/.test(above));
        if (!seen && !begins) return null;
        seen = true;
        open = { by, doc: described };
        doc = described;
        r.code += by;
        i += 3;
        continue;
      }
      let end = i + 1;
      while (end < text.length && text[end] !== c) end += text[end] === '\\' ? 2 : 1;
      if (text[end] !== c) return null;
      r.code += text.slice(i, end + 1);
      r.bare += '""';
      i = end + 1;
    }
    // Code can stand behind the end of a description.
    if (doc && !/[^\s"']/.test(r.bare)) r.doc = true;
    out.push(r);
    if (r.code.trim() && !open && !r.within) above = r.code;
    else if (r.within && !open) above = '';
  }
  return out;
}
