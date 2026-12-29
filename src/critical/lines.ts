import { codeOf } from '../fresh';
import { BREAK, CODE, ORDER, read, type Token } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';
import { FOLLOWS, scan } from './scan';

/** One changed line, with what the rule needs to know of it. */
export type Changed = {
  line: Line;
  gone: boolean;
  /** Without its comments. Empty when nothing on it runs. When in doubt it is the whole line. */
  code: string;
  /** The same with nothing left of its texts, so that words people read are not taken for code. */
  bare: string;
  /** Surely a comment, and one that no tool obeys. */
  comment: boolean;
  tokens: Token[] | null;
  /** The line of the diff just above it, on its own side. */
  above: string | null;
};
/** Changed lines with nothing between them. */
export type Run = Changed[];

const PROSE = /\.(?:md|txt|rst|adoc)$/i;
/** Words that people read. A folder such as `docs/` says nothing, because code can stand there too. */
export const isProse = (path: string) => PROSE.test(path);
const TESTS =
  /\.(?:spec|test)\.[cm]?[jt]sx?$|(?:^|\/)__(?:tests?|mocks|snapshots)__\/|_tests?\.(?:rs|go|py|dart)$|(?:^|\/)(?:test_[^/]+|conftest)\.py$|(?:^|\/)tests?\.rs$|Tests?\.(?:java|kt|swift|cs)$|_spec\.rb$/;
/** Files that only a test run reads, by a name that nothing else has. `src/e2e/keys.ts` can be the product. */
export const isTest = (path: string) => TESTS.test(path);
/** A new indent changes what the code there does. */
const INDENTS = /\.(?:pyi?|ya?ml|pug|haml|sass|coffee|fsx?|nim|mdx?)$|(?:^|\/)Makefile$/i;
export const indentsCount = (path: string) => INDENTS.test(path);

const SLASHES = /\.(?:rs|swift|kts?|java|go|scss|less|c|h|cc|cpp|hpp|m|mm|cs|dart|php|proto|gradle)$/;
const HASHES = /\.(?:py|rb|sh|bash|zsh)$/;
/** What tools of other languages obey, and marks that may be one of those. */
const OBEYED =
  /@\w|\b(?:no(?:qa|sec|lint|sonar|inspection)|pragma|coding[:=]|swiftlint|shellcheck|rubocop|type:|fmt:|mypy|pylint|pyright|frozen_string_literal|clippy|language=)|^\/\/(?:go:|export |\s*\+build|\/\s*<)|^#[![]/i;
/** What opens a text over more than one line. What looks like a comment inside it is none. */
const OPENS: [RegExp, RegExp][] = [
  [/\.py$/, /"""|'''/],
  [/\.(?:sh|bash|zsh|rb|php)$/, /<<|=begin/],
  [/\.(?:swift|kts?|java|dart|cs|gradle)$/, /"""|'''|@"/],
  [/\.(?:go|php|dart|[cm]?[jt]sx?)$/, /`/],
];
/** A line that starts as a comment opens nothing, unless it stands in such a text already. */
function opens(path: string, text: string): boolean {
  if (/\/\*|\*\//.test(text)) return true;
  if (/^\s*(?:\/\/|#\s)/.test(text)) return /"""|'''|"#/.test(text);
  const quotes = text.replace(/'"'|\\"/g, '').match(/"/g)?.length ?? 0;
  return quotes % 2 === 1 || OPENS.some(([where, find]) => where.test(path) && find.test(text));
}

type Side = { lines: Line[]; tokens: Map<Line, Token[]>; code: Map<Line, string>; bare: Map<Line, string> };
const blank = (t: Token, src: string) => {
  const raw = src.slice(t.from, t.to);
  return t.kind === 'text' && /^(["'])[^\n]*\1$/.test(raw) ? '""' : raw;
};

/** Code that Sift can take apart. Null when the piece starts or ends inside a text. */
function words(path: string, lines: Line[]): Side | null {
  const src = lines.map((l) => l.text).join('\n');
  const all = read(src);
  const said = lines.map((l) => ({ text: l.text, changed: true }));
  const holds = codeOf(said);
  if (!all || !holds) return null;
  const side: Side = { lines, tokens: new Map(), code: new Map(), bare: new Map() };
  const jsx = /x$/.test(path);
  let from = 0;
  let at = 0;
  lines.forEach((l, n) => {
    const within = holds.get(said[n]!);
    const to = from + l.text.length;
    while (at < all.length && all[at]!.from < from) at++;
    const mine: Token[] = [];
    for (let i = at; i < all.length && all[i]!.from < to; i++) if (all[i]!.text !== '\n') mine.push(all[i]!);
    if (within !== undefined) {
      // Between two tags, what looks like a comment is text, and code may stand after it.
      const doubt =
        !mine.length || within || mine.at(-1)!.to > to || BREAK.test(l.text) || (jsx && /\/[/*]/.test(l.text));
      if (doubt) {
        side.code.set(l, l.text);
        side.bare.set(l, l.text);
      } else {
        const [first, last] = [mine[0]!.from, mine.at(-1)!.to];
        let code = src.slice(first, last);
        let bare = code;
        if (/\/[/*]/.test(code) || mine.some((t) => t.kind === 'text')) {
          const parts = (say: (t: Token) => string) =>
            mine.map((t, k) => (k && t.from > mine[k - 1]!.to ? ' ' : '') + say(t)).join('');
          code = parts((t) => src.slice(t.from, t.to));
          bare = parts((t) => blank(t, src));
        }
        side.code.set(l, code);
        side.bare.set(l, bare);
        side.tokens.set(l, mine);
      }
    }
    from = to + 1;
  });
  return side;
}

const obeyed = (text: string) => ORDER.test(text) || OBEYED.test(text.trim());
/** In every other language only a whole line that starts as a comment is one, and only when nothing near it is in doubt. */
function plain(path: string, text: string, doubt: boolean): boolean {
  const t = text.trim();
  if (BREAK.test(text) || obeyed(text)) return false;
  if (/\.(?:css|scss|less|c|java|kt|swift|rs|go)$/.test(path) && /^\/\*(?:(?!\/\*|\*\/).)*\*\/$/.test(t)) return true;
  if (doubt) return false;
  // In C, a line that ends so takes the next one with it.
  if (SLASHES.test(path)) return t.startsWith('//') && !t.endsWith('\\');
  return HASHES.test(path) && t.startsWith('#');
}

function side(path: string, lines: Line[]): Side {
  const js = CODE.test(path) ? words(path, lines) : null;
  if (js) return js;
  const read = FOLLOWS.test(path)
    ? scan(
        path,
        lines.map((l) => l.text),
      )
    : null;
  const doubt = CODE.test(path) || lines.some((l) => opens(path, l.text));
  const out: Side = { lines, tokens: new Map(), code: new Map(), bare: new Map() };
  lines.forEach((l, n) => {
    if (!l.text.trim()) return;
    const r = read?.[n];
    if (r && !r.within && (r.code.trim() || !obeyed(l.text))) {
      if (r.code.trim()) {
        out.code.set(l, r.code);
        out.bare.set(l, r.bare);
      }
      return;
    }
    if (!r && plain(path, l.text, doubt)) return;
    out.code.set(l, l.text);
    out.bare.set(l, /'"'|\\"/.test(l.text) ? l.text : l.text.replace(/"[^"]*"/g, '""'));
  });
  return out;
}

/** The changed lines of a file, in runs. */
export function runsOf(f: ChangedFile): Run[] {
  const out: Run[] = [];
  let part: Line[] = [];
  const flush = () => {
    if (!part.some((l) => l.type !== ' ')) return;
    const was = side(
      f.path,
      part.filter((l) => l.type !== '+'),
    );
    const is = side(
      f.path,
      part.filter((l) => l.type !== '-'),
    );
    const above: Record<string, string | null> = { '+': null, '-': null };
    let run: Run = [];
    for (const l of part) {
      if (l.type === ' ') {
        if (run.length) out.push(run);
        run = [];
        above['+'] = above['-'] = l.text;
        continue;
      }
      const s = l.type === '-' ? was : is;
      const code = s.code.get(l) ?? '';
      run.push({
        line: l,
        gone: l.type === '-',
        code: code.trim(),
        bare: (s.bare.get(l) ?? '').trim(),
        comment: !code && !!l.text.trim(),
        tokens: s.tokens.get(l) ?? null,
        above: above[l.type]!,
      });
      if (l.text.trim()) above[l.type] = l.text;
    }
    if (run.length) out.push(run);
  };
  for (const l of toLines(f.patch ?? '')) {
    if ('gap' in l) {
      flush();
      part = [];
    } else part.push(l);
  }
  flush();
  return out;
}

export const indentOf = (text: string) => /^\s*/.exec(text)![0].length;
const OPENS_BLOCK =
  /^(?:(?:export|default|declare|pub(?:\([^)]*\))?|public|private|protected|internal|static|abstract|final|override|open|async|unsafe|extern|const)\s+)*(?:function|class|interface|type|enum|struct|trait|impl|fn|func|fun|def|mod|namespace|macro_rules!)\b|^(?:export\s+)?const\s+\w+(?:: [^=]+)?\s*=\s*(?:async\s*)?(?:\([^()]*\)|\w+)(?:: [^=]+)?\s*=>/;
/** It gives something a name and runs nothing by itself, so where it stands does not matter. */
export const defines = (code: string) => OPENS_BLOCK.test(code);
