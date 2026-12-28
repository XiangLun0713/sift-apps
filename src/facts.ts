import type { Found } from './judgement/script';
import { DEFINES, isName, pieces, read, type Token } from './mechanical';
import type { ChangedFile } from './model';
import { toLines } from './patch';

/** Something the diff itself shows. `renames` marks one that a plain rename causes too. */
export type Fact = { says: string; renames?: boolean };

const JS = /\.[cm]?[jt]sx?$/;
/** Its export is read by a tool, not by other code. */
const CONFIG = /\.config\.[cm]?[jt]s$/;
const CASE = /^\s*(?:test|it)(?:\.(?:skip|only|fixme|each|concurrent|failing|todo))*\s*[(`]/;
const OFF = /^\s*(?:(?:test|it|describe)(?:\.\w+)*\.(?:skip|only|fixme)\b|(?:xit|xtest|xdescribe)\()/;
/** One of these can stand for many tests, so the tests can no longer be counted. */
const LOOP = /\.each\b|\bforEach\(|^\s*for\s*\(/;
const BEFORE_NAME = new Set(['declare', 'abstract', 'async', 'default', 'const', '*']);

const some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** An overload of a function has no body, and taking one away leaves the function. */
function hasBody(t: Token[], from: number): boolean {
  let depth = 0;
  for (let i = from; i < t.length; i++) {
    const x = t[i]!;
    if (!depth && (x.text === ';' || x.first)) return t[i - 1]!.text === '}';
    if ('([{'.includes(x.text)) depth++;
    if (')]}'.includes(x.text)) depth--;
  }
  return depth > 0 || t.at(-1)?.text === '}';
}

/**
 * The names a piece of code exports. `partly` holds functions whose body is not certain to be there, and `unsure` says
 * it exports some that it does not name.
 */
function exportsOf(t: Token[]): { names: string[]; partly: string[]; unsure: boolean } {
  const names: string[] = [];
  const partly: string[] = [];
  let unsure = false;
  for (let i = 0; i < t.length; i++) {
    if (t[i]!.text !== 'export' || !t[i]!.first) continue;
    let k = i + 1;
    if (t[k]?.text === 'type' && t[k + 1]?.text === '{') k++;
    if (t[k]?.text === '{') {
      const end = t.findIndex((x, j) => j > k && x.text === '}');
      // The rest of the list is outside the diff.
      if (end < 0) {
        unsure = true;
        continue;
      }
      for (let j = k + 1; j < end; j++)
        if (isName(t[j]) && (t[j + 1]?.text === ',' || j + 1 === end)) names.push(t[j]!.text);
      continue;
    }
    if (t[k]?.text === '*' && t[k + 1]?.text !== 'as') {
      unsure = true;
      continue;
    }
    if (t[k]?.text === 'default') {
      names.push('default');
      continue;
    }
    let kind = '';
    for (; t[k] && (BEFORE_NAME.has(t[k]!.text) || DEFINES.has(t[k]!.text)); k++)
      if (DEFINES.has(t[k]!.text)) kind = t[k]!.text;
    if (t[k]?.text === '{' || t[k]?.text === '[') unsure = true;
    else if (isName(t[k]) && kind) (kind === 'function' && !hasBody(t, k + 1) ? partly : names).push(t[k]!.text);
  }
  return { names, partly, unsure };
}

/** Exports that go away and come back nowhere in the PR. When the diff leaves a doubt, nothing is said. */
function exportsGone(files: ChangedFile[]): string[] {
  const gone: string[] = [];
  const come = new Set<string>();
  for (const f of files) {
    // Reading a piece takes long, and without this word none can hold an export.
    if (!f.patch?.includes('export') || !JS.test(f.path) || CONFIG.test(f.path)) continue;
    const [was, is] = [new Set<string>(), new Set<string>()];
    let unsure = false;
    for (const [a, b] of pieces(f.patch)) {
      const [x, y] = [read(a), read(b)];
      if (!x || !y) {
        unsure = true;
        continue;
      }
      const now = exportsOf(y);
      unsure ||= now.unsure;
      for (const n of exportsOf(x).names) was.add(n);
      for (const n of [...now.names, ...now.partly]) is.add(n);
    }
    for (const n of is) if (!was.has(n)) come.add(n);
    if (!unsure) for (const n of was) if (!is.has(n)) gone.push(n);
  }
  return gone.filter((n) => !come.has(n));
}

/** Tests that go away or are switched off, over the whole PR, so a test that moves is not counted. */
function testsGone(tests: ChangedFile[]): Fact[] {
  let gone = 0;
  let off = 0;
  let loops = 0;
  for (const f of tests)
    for (const l of toLines(f.patch ?? '')) {
      if ('gap' in l || l.type === ' ') continue;
      const by = l.type === '-' ? 1 : -1;
      if (CASE.test(l.text)) gone += by;
      if (OFF.test(l.text)) off -= by;
      if (by < 0 && LOOP.test(l.text)) loops++;
    }
  const files = tests.filter((f) => f.status === 'removed' && !f.patch).length;
  return [
    ...(gone > 0 && !loops ? [{ says: `Removes ${some(gone, 'test')}` }] : []),
    ...(files ? [{ says: `Deletes ${some(files, 'test file')}` }] : []),
    ...(off > 0 ? [{ says: `Skips tests in ${some(off, 'place')}` }] : []),
  ];
}

/** Each fact is true of the diff alone. A fact can be missed, but it is never guessed. */
export function factsOf(shipped: ChangedFile[], tests: ChangedFile[]): Fact[] {
  const names = exportsGone(shipped);
  const told = names.slice(0, 2).join(names.length === 2 ? ' and ' : ', ');
  const more = names.length > 2 ? ` and ${names.length - 2} more` : '';
  // A file that only moved has no text either, and nothing in it changed.
  const blind = shipped.filter((f) => f.patch === null && !(f.status === 'renamed' && !f.add && !f.del));
  return [
    ...(names.length
      ? [{ says: `Removes ${some(names.length, 'public export')}: ${told}${more}`, renames: true }]
      : []),
    ...testsGone(tests),
    ...(blind.length ? [{ says: `${some(blind.length, 'file has', 'files have')} no text to read` }] : []),
  ];
}

/** What your own scripts found. Like any fact it can hold a change back, and it never makes one look safer. */
export function factsFrom(found: Found[]): Fact[] {
  const lines = new Map<string, number>();
  for (const { script } of found) lines.set(script.find, (lines.get(script.find) ?? 0) + 1);
  return [...lines].map(([find, n]) => ({ says: `Your script found “${find}” in ${some(n, 'new line')}` }));
}
