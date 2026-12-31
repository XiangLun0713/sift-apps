import type { ChangedFile } from './model';
import { toLines } from './patch';

/**
 * Finds changes that cannot alter what the code does: whole files moved, reformatting, comments, whole type
 * declarations, import paths, and renames. It only sees the diff, so anything it is not sure of is not mechanical.
 */
export type Token = {
  text: string;
  kind: 'word' | 'text' | 'mark' /** Space before it on the same line, which counts next to JSX text. */;
  gap: boolean /** First on its line. */;
  first: boolean /** Where it starts and ends in the piece. */;
  from: number;
  to: number;
};

export const CODE = /\.[cm]?[jt]sx?$/;
/** Comments that tools obey. */
export const ORDER =
  /@ts-|@jsx|@flow|[@#]__|eslint|biome|oxlint|istanbul|c8 |v8 |webpack|@vite|prettier-ignore|sourceMappingURL/;
/** After one of these a new line ends the statement. */
const ENDS = new Set(['return', 'throw', 'break', 'continue', 'yield', 'async']);
const BEFORE_REGEX = /^(?:[([{,;:=!&|?+\-*%^~<>]|=>|return|typeof|case|in|of|&&|\|\||\?\?|[=!]==?)$/;
/** The marks of more than one letter. Of two that start alike, the first one here counts. These run for every word of every PR when Sift opens. */
const MARK =
  />>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|&&=|\|\|=|\?\?=|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\*\*|<<|>>/y;
const LONGEST = 200;
const WORD = /[\p{L}\p{N}_$#@]{1,200}/uy;
const IN_WORD = Uint8Array.from({ length: 128 }, (_, c) => (/[\w$#@]/.test(String.fromCharCode(c)) ? 1 : 0));
/** The word that starts here, if any. Most are plain letters, and those are much faster to read one by one. */
function wordAt(src: string, from: number): string | undefined {
  const end = Math.min(src.length, from + LONGEST);
  let i = from;
  while (i < end && IN_WORD[src.charCodeAt(i)]) i++;
  if (i < end && src.charCodeAt(i) > 127) return here(WORD, src, from);
  return i > from ? src.slice(from, i) : undefined;
}
const SPACE = /\s/;
/** What `by` finds exactly here. */
function here(by: RegExp, src: string, at: number): string | undefined {
  by.lastIndex = at;
  return by.exec(src)?.[0];
}

/** Null when the piece starts or ends inside a string or a comment, so its words cannot be trusted. */
export function read(code: string): Token[] | null {
  // A piece that starts inside a doc comment. What stands after its end is code.
  let src = code;
  const doc = /^(?:[ \t]*\*(?!\/)(?:(?!\/\*|\*\/).)*\n)*[ \t]*\*\//.exec(src);
  if (doc && ORDER.test(doc[0])) return null;
  if (doc) src = src.slice(doc[0].length);
  const cut = code.length - src.length;
  const out: Token[] = [];
  let i = 0;
  let gap = false;
  let first = true;
  const push = (text: string, kind: Token['kind']) => {
    out.push({ text, kind, gap, first, from: cut + i, to: cut + i + text.length });
    gap = first = false;
  };
  while (i < src.length) {
    const c = src[i]!;
    const last = out.at(-1);
    if (c === '\n') {
      if (last && ENDS.has(last.text)) push('\n', 'mark');
      gap = false;
      first = true;
      i++;
    } else if (c === ' ' || SPACE.test(c)) {
      gap = true;
      i++;
    } else if (c === '/' && src[i + 1] === '/' && src[i - 1] !== ':') {
      const end = src.indexOf('\n', i);
      const text = src.slice(i, end < 0 ? src.length : end);
      // It may be the end of a comment that starts above the piece, with code after it.
      if (text.includes('*/')) return null;
      if (ORDER.test(text)) push(text.trim(), 'text');
      i += text.length;
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) return null;
      const text = src.slice(i, end + 2);
      if (ORDER.test(text)) push(text, 'text');
      i = end + 2;
    } else if (c === '`') {
      const end = template(src, i);
      if (end < 0) return null;
      push(src.slice(i, end), 'text');
      i = end;
    } else if (c === '"' || c === "'") {
      let end = i + 1;
      while (end < src.length && src[end] !== c && src[end] !== '\n') end += src[end] === '\\' ? 2 : 1;
      if (src[end] !== c) {
        // An apostrophe in JSX text. The rest of the line is compared as it is.
        const stop = src.indexOf('\n', i);
        push(src.slice(i, stop < 0 ? src.length : stop), 'text');
        i = stop < 0 ? src.length : stop;
        continue;
      }
      const inside = src.slice(i + 1, end);
      push(/["'\\]/.test(inside) ? src.slice(i, end + 1) : `'${inside}'`, 'text');
      i = end + 1;
    } else if (c === '/' && src[i + 1] !== '>' && last?.text !== '<' && (!last || BEFORE_REGEX.test(last.text))) {
      const m = /^\/(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/\w*/.exec(src.slice(i));
      const text = m?.[0] ?? c;
      push(text, m ? 'text' : 'mark');
      i += text.length;
    } else {
      const word = wordAt(src, i);
      const text = word ?? here(MARK, src, i) ?? c;
      push(text, word ? 'word' : 'mark');
      i += text.length;
    }
  }
  return out;
}

function template(src: string, from: number): number {
  let i = from + 1;
  while (i < src.length) {
    if (src[i] === '\\') i += 2;
    else if (src[i] === '`') return i + 1;
    else if (src.startsWith('${', i)) {
      let depth = 1;
      i += 2;
      while (i < src.length && depth) {
        if (src[i] === '`') {
          i = template(src, i);
          if (i < 0) return -1;
          continue;
        }
        if (src[i] === '{') depth++;
        if (src[i] === '}') depth--;
        i++;
      }
    } else i++;
  }
  return -1;
}

const STARTS = new Set([undefined, ';', '}', 'export', 'declare', "'use client'", "'use strict'"]);
export const isName = (t: Token | undefined) => t?.kind === 'word' && /^[\p{L}_$]/u.test(t.text);

const GOES_ON = /^(?:[|&=?:<,;]|=>|extends|keyof|typeof|infer)$/;
/** Where a whole type or interface that starts at `i` ends, or -1. */
function typeEnd(t: Token[], i: number): number {
  if (!isName(t[i + 1]) || !STARTS.has(t[i - 1]?.text)) return -1;
  const open = t[i + 2]?.text;
  const inter = t[i]!.text === 'interface';
  if (inter ? !['{', 'extends', '<'].includes(open ?? '') : !['=', '<'].includes(open ?? '')) return -1;
  let depth = 0;
  for (let k = i + 2; k < t.length; k++) {
    const x = t[k]!.text;
    // Without a semicolon it may have ended on the line above, and what follows would be code.
    if (!inter && !depth && t[k]!.first && !GOES_ON.test(x) && !GOES_ON.test(t[k - 1]!.text)) return -1;
    if ('([{'.includes(x)) depth++;
    if (')]}'.includes(x)) {
      depth--;
      if (depth < 0) return -1;
      if (inter && !depth && x === '}') return k + 1;
    }
    if (!inter && x === ';' && !depth) return k + 1;
  }
  return -1;
}

type Import = { names: string; from: string };
/** Takes whole imports and whole type declarations out, because their place in the file does not matter. */
function split(t: Token[]): { rest: Token[]; imports: Import[] } {
  const rest: Token[] = [];
  const imports: Import[] = [];
  for (let i = 0; i < t.length;) {
    const x = t[i]!;
    if (x.text === 'type' || x.text === 'interface') {
      const end = typeEnd(t, i);
      if (end > 0) {
        while (['export', 'declare'].includes(rest.at(-1)?.text ?? '')) rest.pop();
        i = end;
        continue;
      }
    }
    if (x.text === 'import' && t[i - 1]?.text !== '.' && t[i + 1]?.text !== '(' && t[i + 1]?.kind !== 'text') {
      const at = t.findIndex(
        (y, k) => k > i && (y.text === 'from' || y.text === ';' || y.text === 'import' || y.text === '='),
      );
      if (at > 0 && t[at]!.text === 'from' && t[at + 1]?.kind === 'text') {
        const words = t.slice(i + 1, at).map((y) => y.text);
        const from = t[at + 1]!.text;
        i = at + 2;
        if (t[i]?.text === ';') i++;
        if (words[0] === 'type' && words[1] !== ',') continue;
        const open = words.indexOf('{');
        const lead = (open < 0 ? words : words.slice(0, open)).filter((w) => w !== ',').join(' ');
        if (lead) imports.push({ names: lead, from });
        if (open >= 0)
          for (const n of words
            .slice(open + 1, -1)
            .join(' ')
            .split(','))
            if (n.trim()) imports.push({ names: `{ ${n.trim()} }`, from });
        continue;
      }
    }
    rest.push(x);
    i++;
  }
  return { rest, imports };
}

/** Without one of these words a piece has nothing to take out, and most have none. */
const HAS_WHOLE = /import|type|interface/;
const whole = (t: Token[]): { rest: Token[]; imports: Import[] } => ({ rest: t, imports: [] });

export const closes = (t: Token | undefined) => !!t && ')]}'.includes(t.text);
/** A comma before a closing bracket is only style, except in an array, where two of them make a hole. */
export const tidy = (t: Token[]) => t.filter((x, i) => !(x.text === ',' && closes(t[i + 1]) && isValue(t[i - 1])));
const isValue = (t: Token | undefined) => !!t && t.text !== ',' && t.text !== '[' && t.text !== '(' && t.text !== '{';

const segments = (from: string) =>
  from
    .slice(1, -1)
    .replace(/(?:\/index)?(?:\.[cm]?[jt]sx?)?$/, '')
    .split('/')
    .filter((s) => s && s !== '.' && s !== '..');
/** The same module by another path: the same last two parts, or a file that this PR moved there. */
function samePlace(a: string, b: string, moved: string[]): boolean {
  if (a === b) return true;
  const [x, y] = [segments(a), segments(b)];
  if (!x.length || !y.length || x.at(-1) !== y.at(-1)) return false;
  if (x.length > 1 && y.length > 1 && x.at(-2) === y.at(-2)) return true;
  const tail = y.slice(-2).join('/');
  return moved.some((m) => {
    const p = `/${segments(`'${m}'`).join('/')}`;
    return p.endsWith(`/${tail}`) || (y.length === 1 && p.endsWith(`/${y[0]}`));
  });
}

/** Names that changed, over the whole PR. */
type Names = {
  to: Map<string, string>;
  back: Map<string, string>;
  defined: Set<string>;
  before: Set<string>;
  after: Set<string>;
};
export const KEYWORDS = new Set(
  'as async await case class const default delete do else enum export extends finally for from function if implements import in instanceof interface is keyof let new of return satisfies static super switch throw try type typeof var void while yield'.split(
    ' ',
  ),
);
export const DEFINES = new Set(['const', 'let', 'var', 'function', 'class', 'enum', 'type', 'interface']);

function rename(a: Token[], b: Token[], names: Names): boolean {
  if (a.length !== b.length) return false;
  const open: { text: string; list: boolean }[] = [];
  let list = false;
  for (let i = 0; i < a.length; i++) {
    const [x, y] = [a[i]!, b[i]!];
    const next = a[i + 1];
    const before = a[i - 1];
    if (x.text === 'import' || x.text === 'export') list = true;
    else if (x.text !== '{' && x.text !== '*' && !open.length) list = false;
    if (x.text === '{') open.push({ text: '{', list });
    else if (x.text === '(' || x.text === '[') open.push({ text: x.text, list: false });
    else if (closes(x)) open.pop();
    if (x.kind !== y.kind) return false;
    // Space is text in JSX, where words meet a tag or a brace.
    const edge = (p: Token | undefined, q: Token) =>
      !!p && ((/^[>}]$/.test(p.text) && q.kind !== 'mark') || (p.kind !== 'mark' && /^[<{]$/.test(q.text)));
    if (x.gap !== y.gap && edge(before, x)) return false;
    if (x.text === y.text) continue;
    if (!isName(x) || !isName(y)) return false;
    // Each of these is a name that other code or a server may rely on.
    if (before?.text === '.' || before?.text === '?.' || next?.text === ':' || (next?.text === '=' && !next.gap))
      return false;
    const inside = open.at(-1);
    if (inside?.text === '{' && !inside.list && /^[{,]$/.test(before?.text ?? '') && /^[},]$/.test(next?.text ?? ''))
      return false;
    // Words side by side, or between tags, are text that people read.
    if (
      (before?.text === '>' && next?.text === '<') ||
      (before?.text !== '<' &&
        before?.text !== '/' &&
        [before, next].some((t) => t?.kind === 'word' && !KEYWORDS.has(t.text)))
    )
      return false;
    if ((names.to.get(x.text) ?? y.text) !== y.text || (names.back.get(y.text) ?? x.text) !== x.text) return false;
    names.to.set(x.text, y.text);
    names.back.set(y.text, x.text);
    if (before && DEFINES.has(before.text)) names.defined.add(x.text);
  }
  return true;
}

function sameImports(a: Import[], b: Import[], names: Names, moved: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...b];
  for (const x of a) {
    const pick = (test: (y: Import) => boolean) => {
      const i = left.findIndex(test);
      if (i < 0) return false;
      left.splice(i, 1);
      return true;
    };
    const now = x.names.replace(/[\p{L}_$][\p{L}\p{N}_$]*/gu, (w) =>
      names.to.has(w) && names.defined.has(w) ? names.to.get(w)! : w,
    );
    if (
      !pick((y) => y.names === x.names && y.from === x.from) &&
      !pick((y) => (y.names === x.names || y.names === now) && samePlace(x.from, y.from, moved))
    )
      return false;
  }
  return true;
}

/** Each of these ends a line, and with it a line comment, but a diff does not show that. */
export const BREAK = /[\u2028\u2029]|\r(?!\n|$)/;
/** What kind of mechanical change this is, in a few words, or null. */
export function mechanical(files: ChangedFile[]): string | null {
  if (!files.length || files.some((f) => !CODE.test(f.path))) return null;
  const moved = files.filter((f) => f.status === 'renamed').map((f) => f.path);
  const names: Names = { to: new Map(), back: new Map(), defined: new Set(), before: new Set(), after: new Set() };
  const imports: [Import[], Import[]][] = [];
  for (const f of files) {
    if (f.status === 'renamed' && !f.add && !f.del) continue;
    if (!f.patch || (f.status !== 'modified' && f.status !== 'renamed')) return null;
    if (BREAK.test(f.patch)) return null;
    const all: [Import[], Import[]] = [[], []];
    for (const [was, is] of pieces(f.patch)) {
      const [x, y] = [read(was), read(is)];
      if (!x || !y) return null;
      for (const t of x) if (t.kind === 'word') names.before.add(t.text);
      for (const t of y) if (t.kind === 'word') names.after.add(t.text);
      const [a, b] = [HAS_WHOLE.test(was) ? split(x) : whole(x), HAS_WHOLE.test(is) ? split(y) : whole(y)];
      if (!rename(tidy(a.rest), tidy(b.rest), names)) return null;
      all[0].push(...a.imports);
      all[1].push(...b.imports);
    }
    imports.push(all);
  }
  for (const [from, to] of names.to)
    if (!names.defined.has(from) || names.before.has(to) || names.after.has(from)) return null;
  if (imports.some(([a, b]) => !sameImports(a, b, names, moved))) return null;
  const said = [
    ...(moved.length ? [moved.length === 1 ? 'a file moved' : `${moved.length} files moved`] : []),
    ...(names.to.size
      ? [names.to.size === 1 ? `${[...names.to][0]!.join(' renamed to ')}` : `${names.to.size} names changed`]
      : []),
  ];
  return said.join(', ') || 'only comments, types, imports or layout';
}

const known = new WeakMap<ChangedFile, string | null>();
/** The same for one file by itself, worked out once. */
export function mechanicalFile(f: ChangedFile): string | null {
  const had = known.get(f);
  if (had !== undefined) return had;
  const now = mechanical([f]);
  known.set(f, now);
  return now;
}

/** The old and the new text of each part of a patch. */
export function pieces(patch: string): [string, string][] {
  const out: [string[], string[]][] = [];
  for (const l of toLines(patch)) {
    if ('gap' in l) {
      out.push([[], []]);
      continue;
    }
    const now = out.at(-1) ?? out[out.push([[], []]) - 1]!;
    if (l.type !== '+') now[0].push(l.text);
    if (l.type !== '-') now[1].push(l.text);
  }
  return out.map(([a, b]) => [a.join('\n'), b.join('\n')]);
}
