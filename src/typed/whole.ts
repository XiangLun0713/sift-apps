import ts from 'typescript';

/** What the checker calls the plugin. Nobody would write this name, so using it is an unknown name as it should be. */
export const NAME = '$plugin$';
/** A plugin is one expression. This makes a statement of it, which also says what type it has to be. */
export const HEAD = `const ${NAME}: SiftPlugin = `;

/** Text that is not in the box. With `late`, the cursor at this place stands before it. */
type Put = { at: number; text: string; late?: boolean };
/** The plugin as the checker reads it, and the way between places in it and in the box. */
export type Whole = { text: string; into(at: number): number; back(at: number): number };

export const parse = (text: string) =>
  ts.createSourceFile('plugin.ts', text, ts.ScriptTarget.ES2024, true, ts.ScriptKind.TS);

/** The expression that the plugin is, without the brackets around it. */
export function plugin(file: ts.SourceFile): ts.Expression | undefined {
  const [first] = file.statements;
  let all = first && ts.isVariableStatement(first) ? first.declarationList.declarations[0]?.initializer : undefined;
  while (all && ts.isParenthesizedExpression(all)) all = all.expression;
  return all;
}

/** What `fills` can name. A test holds this against plugin.d.ts. */
export const PLACES = ['panel', 'brief', 'comments', 'log', 'list', 'code'];

/** The function that gets the PR, and the type of what it has to give back. */
function main(file: ts.SourceFile): { run: ts.FunctionLikeDeclaration; gives: string } | undefined {
  const all = plugin(file);
  if (!all) return undefined;
  if (ts.isArrowFunction(all) || ts.isFunctionExpression(all)) return { run: all, gives: 'PluginPart[]' };
  if (!ts.isObjectLiteralExpression(all)) return undefined;
  const named = (name: string) => all.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === name);
  const [run, fills] = [named('run'), named('fills')];
  const value = run && ts.isPropertyAssignment(run) ? run.initializer : run;
  if (!value || !(ts.isArrowFunction(value) || ts.isFunctionExpression(value) || ts.isMethodDeclaration(value)))
    return undefined;
  const places = fills && ts.isPropertyAssignment(fills) ? fills.initializer : undefined;
  const names =
    places && ts.isArrayLiteralExpression(places)
      ? places.elements.map((e) => (ts.isStringLiteral(e) && PLACES.includes(e.text) ? JSON.stringify(e.text) : null))
      : [null];
  // Then what it gives for another place, which Sift would throw away, is an error already here.
  return {
    run: value,
    gives: names.length && !names.includes(null) ? `Pick<PluginAdds, ${names.join(' | ')}>` : 'PluginAdds',
  };
}

/** Says out loud what the plugin has to give back. Without that, the checker finds less and can only point at all of it. */
function promise(file: ts.SourceFile): Put[] {
  const found = main(file);
  if (!found || found.run.type || found.run.asteriskToken) return [];
  const { run, gives } = found;
  if (ts.canHaveModifiers(run) && ts.getModifiers(run)?.length) return [];
  const close = run.getChildren(file).find((c) => c.kind === ts.SyntaxKind.CloseParenToken);
  if (close) return [{ at: close.end, text: `: ${gives}`, late: true }];
  const [only] = run.parameters;
  if (!only) return [];
  return [
    { at: only.getStart(file), text: '(' },
    { at: only.end, text: `): ${gives}`, late: true },
  ];
}

export function whole(source: string): Whole {
  const head = HEAD.length;
  const puts: Put[] = [{ at: 0, text: HEAD }, ...promise(parse(HEAD + source)).map((p) => ({ ...p, at: p.at - head }))];
  let text = '';
  let from = 0;
  for (const p of puts) {
    text += source.slice(from, p.at) + p.text;
    from = p.at;
  }
  text += source.slice(from);
  return {
    text,
    into: (at) => puts.reduce((to, p) => (p.at < at || (p.at === at && !p.late) ? to + p.text.length : to), at),
    back: (at) => {
      let before = 0;
      for (const p of puts) {
        if (at <= p.at + before) break;
        if (at < p.at + before + p.text.length) return p.at;
        before += p.text.length;
      }
      return Math.max(0, at - before);
    },
  };
}
