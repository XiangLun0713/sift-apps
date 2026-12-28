/** The functions of a file, each known by what it says. So the screen tests that ran one are still known after it moved. */
import { join, relative } from 'node:path';
import type { BunPlugin } from 'bun';
import ts from 'typescript';

export type Fn = { key: string; start: number; end: number; block: boolean };
const root = join(import.meta.dir, '..');
const short = (text: string) => Bun.hash(text.replace(/\s+/g, ' ')).toString(36).slice(0, 7);

/** A function without those inside it. They count by themselves, and only their number shows here. */
function own(node: ts.Node, file: ts.SourceFile, top = node): string {
  if (node !== top && isFn(node)) return '{}';
  if (node.getChildCount(file) === 0) return node.getText(file);
  return node
    .getChildren(file)
    .map((n) => own(n, file, top))
    .join(' ');
}
type WithBody = ts.FunctionLikeDeclaration & { body: ts.ConciseBody };
const isFn = (n: ts.Node): n is WithBody => ts.isFunctionLike(n) && 'body' in n && Boolean(n.body);

/** Whether a line at the top of a file does something by itself. A function there only matters to who calls it. */
function acts(s: ts.Statement): boolean {
  if (ts.isImportDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) return false;
  if (ts.isFunctionDeclaration(s)) return false;
  if (!ts.isVariableStatement(s)) return true;
  return !s.declarationList.declarations.every((d) => d.initializer && isFn(d.initializer));
}

/** `rest` is all that stands outside of functions, such as a list or a number that others read. */
export function functions(path: string, text: string): { fns: Fn[]; rest: string } {
  const kind = path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
  const fns: Fn[] = [];
  const walk = (n: ts.Node) => {
    if (isFn(n))
      fns.push({
        key: short(own(n, file)),
        start: n.body.getStart(file),
        end: n.body.end,
        block: ts.isBlock(n.body),
      });
    n.forEachChild(walk);
  };
  walk(file);
  const rest = file.statements.filter(acts).map((s) => own(s, file, file));
  return { fns, rest: short(rest.join('\n')) };
}

/** The same code, where each function says that it runs. */
export function marked(path: string, text: string): string {
  const cuts = functions(path, text).fns.flatMap(({ key, start, end, block }, i) => {
    const say = `globalThis.__marked?.(${JSON.stringify(`${path} ${key}`)})`;
    return block
      ? [{ at: start + 1, add: `${say};`, i }]
      : [
          { at: start, add: `(${say},`, i },
          { at: end, add: ')', i: -i },
        ];
  });
  let out = '';
  let from = 0;
  for (const { at, add } of cuts.sort((a, b) => a.at - b.at || a.i - b.i)) {
    out += text.slice(from, at) + add;
    from = at;
  }
  return out + text.slice(from);
}

/** Only for `bun run record`. What people get is never built with it. */
export const marks: BunPlugin = {
  name: 'marks',
  setup: (b) => {
    b.onLoad({ filter: /\/(?:src|terminal)\/[^.]+\.tsx?$/ }, async ({ path }) => ({
      contents: marked(relative(root, path), await Bun.file(path).text()),
      loader: path.endsWith('x') ? 'tsx' : 'ts',
    }));
  },
};
