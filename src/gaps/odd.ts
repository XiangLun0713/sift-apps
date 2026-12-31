import { kindOf } from '../kind';
import { CODE, read, type Token } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';

/** A new route without a check that its neighbour in the same file has, or a route that lost the one it had. */
export type Odd = {
  path: string;
  line: number;
  /** One plain sentence. */
  says: string;
  /** What is not there, as the neighbour has it. */
  missing: string;
  /** Both lines, so that nobody has to look for the neighbour. */
  own: string;
  /** `was` says that it is the line as it was before this PR, with its old number. */
  near: { line: number; text: string; was?: true };
};

/** Only what keeps people out counts. A cache or an upload that a neighbour has says nothing. */
const CHECK =
  /auth|login|signed|session|user|role|admin|permi|scope|polic|guard|access|protect|secur|require|ensure|verif|csrf|limit|throttl/i;
/** These sound like one and open the door. */
const OPEN = /optional|public|anonym|permitall/i;
/** Words of a check in the code of a route itself. */
const INSIDE =
  /\b40[13]\b|forbidden|unauthori|denied|is_?admin|role|permi|authori[sz]e|\bcan[A-Z(]|(?:check|assert|ensure|require)\w*(?:Access|Auth|User)/i;
const VERBS = /^(?:get|post|put|patch|delete|del|all)$/;
const MARKED = /^\s*@(?:\w+\.)*(get|post|put|patch|delete|route)(?:mapping)?\s*(?:\(|$)/i;

type Check = { name: string; text: string };
type Route = {
  verb: string;
  url: string;
  line: number;
  text: string;
  checks: Check[];
  /** In a class, which gives all of them one address. */
  inClass?: boolean;
};
type Side = 'old' | 'new';
const isCheck = (c: Check) => CHECK.test(c.name) && !OPEN.test(c.name);
const isEnd = (t: Token) => ')]}'.includes(t.text);
const isStart = (t: Token) => '([{'.includes(t.text);

/** `router.get('/orders', requireUser, …)`, with what stands between its address and what it does. */
function calls(lines: Line[], side: Side): Route[] {
  const src = lines.map((l) => l.text).join('\n');
  // Every one has an address, and `cache.get(key)` has none. Reading the piece takes much longer than looking for it.
  if (!/["'`]\//.test(src)) return [];
  const t = read(src);
  if (!t) return [];
  const starts: number[] = [];
  let sum = 0;
  for (const l of lines) {
    starts.push(sum);
    sum += l.text.length + 1;
  }
  return t.flatMap((x, i): Route[] => {
    const url = t[i + 4];
    if (!x.first || x.kind !== 'word' || t[i + 1]?.text !== '.' || !VERBS.test(t[i + 2]?.text ?? '')) return [];
    if (t[i + 3]?.text !== '(' || url?.kind !== 'text' || !/^['"`]\//.test(url.text)) return [];
    const checks: Check[] = [];
    let depth = 0;
    let from = -1;
    let ended = false;
    let does = false;
    for (let k = i + 5; k < t.length && !ended; k++) {
      const at = t[k]!;
      if (!depth && (at.text === ',' || isEnd(at))) {
        const [a, b] = [t[from], t[k - 1]];
        does ||= from > 0 && from < k && a?.kind === 'word';
        // The last one is what the route does.
        if (a?.kind === 'word' && b && at.text === ',') {
          const text = src.slice(a.from, b.to).replace(/\s+/g, ' ');
          checks.push({ name: /^[\w$.]+/.exec(text)?.[0] ?? '', text });
        }
        from = k + 1;
        ended = isEnd(at);
        // From here on it is the code of the route.
      } else if (!depth && (at.text === '=>' || at.text === 'function')) ended = does = true;
      else if (isStart(at)) depth++;
      else if (isEnd(at)) depth--;
    }
    // `api.get('/orders')` asks for one, and is none.
    if (!ended || !does) return [];
    const line = lines[starts.findLastIndex((s) => s <= x.from)]!;
    return [
      {
        verb: t[i + 2]!.text,
        url: url.text.slice(1, -1),
        line: line[side],
        text: line.text.trim(),
        checks: checks.filter(isCheck),
      },
    ];
  });
}

/** `@Get('orders')` or `@PostMapping("/orders")`, with the other marks on the same function. */
function marked(lines: Line[], side: Side): Route[] {
  const out: Route[] = [];
  for (let i = 0; i < lines.length; i++) {
    const from = i;
    while (/^\s*@\w/.test(lines[i]?.text ?? '')) i++;
    const marks = lines.slice(from, i);
    const at = marks.find((l) => MARKED.test(l.text));
    if (!at) continue;
    out.push({
      verb: MARKED.exec(at.text)![1]!.toLowerCase(),
      url: /["'`]([^"'`]*)["'`]/.exec(at.text)?.[1] ?? '',
      line: at[side],
      text: at.text.trim(),
      inClass: !/@\w+\./.test(at.text),
      checks: marks
        .filter((l) => l !== at)
        .map(({ text }) => ({ name: /^\s*(@[\w.]+)/.exec(text)![1]!, text: text.trim() }))
        .filter((c) => isCheck({ ...c, name: c.text })),
    });
  }
  return out;
}

const routesIn = (path: string, lines: Line[], side: Side = 'new') => [
  ...(CODE.test(path) ? calls(lines, side) : []),
  ...marked(lines, side),
];
/** The pieces of a patch as they were, or as they are now. */
function hunks(f: ChangedFile, not: '+' | '-'): Line[][] {
  const out: Line[][] = [];
  for (const l of toLines(f.patch ?? '')) {
    if ('gap' in l) out.push([]);
    else if (l.type !== not) out.at(-1)?.push(l);
  }
  return out;
}

const has = (r: Route, c: Check) => r.checks.some((x) => x.name === c.name);
const steps = (url: string) => url.split('/').filter(Boolean);
/** How many steps two addresses share from the start. A part that stands for any value is no sign of a common place. */
function shared(a: string, b: string): number {
  const [x, y] = [steps(a), steps(b)];
  let n = 0;
  while (n < x.length && x[n] === y[n] && !/^[:{*$]/.test(x[n]!)) n++;
  return n;
}
/** Those with the most of its address in common. With nothing in common only a class makes neighbours of them, and then it takes two. */
function neighbours(r: Route, all: Route[]): Route[] {
  const most = Math.max(0, ...all.map((x) => shared(r.url, x.url)));
  if (most) return all.filter((x) => shared(r.url, x.url) === most);
  const same = all.filter((x) => x.inClass && r.inClass);
  return same.length > 1 ? same : [];
}

/** The code of the route on this line, up to the line that ends it. */
function codeOf(lines: Line[], from: number): string {
  const deep = (l: Line) => l.text.length - l.text.trimStart().length;
  const first = lines.findIndex((l) => l.new === from);
  if (first < 0) return '';
  const end = lines.findIndex((l, i) => i > first && /^\s*[)}]/.test(l.text) && deep(l) <= deep(lines[first]!));
  return lines
    .slice(first + 1, end < 0 ? undefined : end)
    .map((l) => l.text)
    .join('\n');
}

const newLines = (f: ChangedFile) =>
  new Map(toLines(f.patch ?? '').flatMap((l) => ('gap' in l || l.type !== '+' ? [] : [[l.new, l.text] as const])));
/** Asked of every PR when Sift opens, so nothing is taken apart for it. */
const ROUTE =
  /^\+\s*(?:@(?:\w+\.)*(?:get|post|put|patch|delete|route)|[\w$]+\.(?:get|post|put|patch|delete|del|all)\()/im;
/** Whether the whole file could show a neighbour that its patch does not have. */
export const wantsText = (f: ChangedFile) => f.status !== 'added' && !!f.patch && ROUTE.test(f.patch);

/**
 * New routes that lack a check which every closest neighbour has. By fixed rules on the text, so it can miss one, and it
 * names only what stands in the same file. `texts` holds files as they are now, for neighbours that the diff leaves out.
 */
export function oddOnes(files: ChangedFile[], texts: ReadonlyMap<string, string> = new Map()): Odd[] {
  const id = (r: Route) => `${r.verb} ${r.url}`;
  // Not read for a PR without a route, and most have none.
  const some = files.filter((f) => f.patch && ROUTE.test(f.patch) && kindOf(f.path) === 'code');
  if (!some.length) return [];
  // One that was there before, here or in a file it moved from, is not new.
  const old = new Map(
    files.flatMap((f) => hunks(f, '+').flatMap((h) => routesIn(f.path, h, 'old'))).map((r) => [id(r), r]),
  );
  return some.flatMap((f) => {
    const fresh = newLines(f);
    const text = texts.get(f.path)?.split('\n');
    // A text of another version would point at the wrong lines.
    const whole = text && [...fresh].every(([n, t]) => text[n - 1]?.trimEnd() === t.trimEnd());
    const pieces = whole
      ? [text.map((t, i): Line => ({ type: ' ', old: 0, new: i + 1, text: t, at: 0 }))]
      : hunks(f, '-');
    const all = pieces.flatMap((p) => routesIn(f.path, p));
    const [come, here] = [all.filter((r) => fresh.has(r.line)), all.filter((r) => !fresh.has(r.line))];
    const odd = (r: Route, near: Route, missing: Check[], says: (names: string) => string, was?: true) => {
      const names = missing.map((c) => c.text).join(' and ');
      const { line, text } = near;
      return { path: f.path, line: r.line, says: says(names), missing: names, own: r.text, near: { line, text, was } };
    };
    return come.flatMap((r): Odd[] => {
      const had = old.get(id(r));
      if (had) {
        const lost = had.checks.filter((c) => !has(r, c));
        // Another check in its place is a change to read, and no gap.
        if (!lost.length || r.checks.length >= had.checks.length) return [];
        return [odd(r, had, lost, (names) => `This route had ${names} before, and has it no more`, true)];
      }
      const by = neighbours(r, here);
      const near = by.toSorted((a, b) => Math.abs(a.line - r.line) - Math.abs(b.line - r.line))[0];
      const missing = near?.checks.filter((c) => !has(r, c) && by.every((x) => has(x, c))) ?? [];
      if (!near || !missing.length) return [];
      // It may keep people out in its own way, and then nothing is certain.
      if (pieces.some((p) => INSIDE.test(codeOf(p, r.line)))) return [];
      return [odd(r, near, missing, (names) => `This new route has no ${names}, and the one at line ${near.line} has`)];
    });
  });
}
