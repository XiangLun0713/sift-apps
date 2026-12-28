import ts from 'typescript';
import type { Whole } from './whole';

/** Something wrong with a part of the text. */
export type Fault = { from: number; to: number; text: string };

const LOOSE = 'has no known type';
/** Names the language has, but the engine of the plugins does not. */
const ABSENT = new Set(['Intl']);
/** Where a value goes to something that says which type it wants. */
const goesOn = (n: ts.Node) => {
  const { parent: p } = n;
  return (
    ((ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p) || ts.isParameter(p)) && p.initializer === n) ||
    (ts.isCallExpression(p) && p.expression !== n) ||
    (ts.isArrowFunction(p) && p.body === n) ||
    ts.isReturnStatement(p) ||
    ts.isShorthandPropertyAssignment(p) ||
    ts.isArrayLiteralExpression(p) ||
    ts.isSpreadElement(p)
  );
};

/** What every plugin has to keep to, on top of what the checker says. Each is a way to make the checker look away, or to leave. */
export function banned(file: ts.SourceFile): Fault[] {
  const found: Fault[] = [];
  const say = (n: ts.Node, text: string) => found.push({ from: n.getStart(file), to: n.end, text });
  const go = (n: ts.Node) => {
    if (n.kind === ts.SyntaxKind.AnyKeyword)
      say(n, '“any” is not allowed. Name the type, or write “unknown” and test it.');
    else if (ts.isAsExpression(n) && !ts.isConstTypeReference(n.type))
      say(n.type, '“as” makes the checker look away. Test the value instead.');
    else if (ts.isTypeAssertionExpression(n))
      say(n.type, 'A type in front of a value makes the checker look away. Test the value instead.');
    else if (ts.isNonNullExpression(n))
      found.push({ from: n.end - 1, to: n.end, text: '“!” makes the checker look away. Test for undefined instead.' });
    else if ((ts.isVariableDeclaration(n) || ts.isPropertyDeclaration(n)) && n.exclamationToken)
      say(n.exclamationToken, '“!” makes the checker look away. Give it a value here.');
    else if (n.kind === ts.SyntaxKind.ImportKeyword || ts.isImportTypeNode(n))
      say(n, 'A plugin stands alone, so it cannot import anything.');
    else if (
      ts.isIdentifier(n) &&
      ABSENT.has(n.text) &&
      ts.isPropertyAccessExpression(n.parent) &&
      n.parent.expression === n
    )
      say(n, `“${n.text}” is not there when a plugin runs.`);
    ts.forEachChild(n, go);
  };
  go(file);
  const [first, second] = file.statements;
  const more = second ?? (first && ts.isVariableStatement(first) ? first.declarationList.declarations[1] : undefined);
  if (more) say(more, 'A plugin is one function or one object, and nothing can stand beside it.');
  return found;
}

/** The library gives back “any” in places, which would switch the checker off for all that follows. */
export function loose(file: ts.SourceFile, types: ts.TypeChecker): Fault[] {
  const found: Fault[] = [];
  const isAny = (t: ts.Type) => !!(t.flags & ts.TypeFlags.Any);
  const partsOf = (t: ts.Type) =>
    t.flags & ts.TypeFlags.Object && (t as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference
      ? types.getTypeArguments(t as ts.TypeReference)
      : [];
  const holdsAny = (t: ts.Type, deep = 3): boolean =>
    isAny(t) || (deep > 0 && partsOf(t).some((p) => holdsAny(p, deep - 1)));
  /** Whether it may be anything there, because it has to be tested before it is used. */
  const takes = (t: ts.Type | undefined): boolean =>
    !!t &&
    (!!(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) || (partsOf(t).length > 0 && partsOf(t).every(takes)));
  const name = (n: ts.BindingName) =>
    ts.isIdentifier(n) &&
    isAny(types.getTypeAtLocation(n)) &&
    found.push({
      from: n.getStart(file),
      to: n.end,
      text: `“${n.text}” ${LOOSE}. Write “${n.text}: unknown” and test it.`,
    });
  const go = (n: ts.Node) => {
    const access = ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
    if (access || ts.isCallExpression(n) || ts.isNewExpression(n) || (ts.isIdentifier(n) && goesOn(n))) {
      const known = ts.isIdentifier(n) || !isAny(types.getTypeAtLocation(n.expression));
      const type = types.getTypeAtLocation(n);
      if (known && !ts.isExpressionStatement(n.parent) && holdsAny(type) && !takes(types.getContextualType(n)))
        found.push({
          from: n.getStart(file),
          to: n.end,
          text: isAny(type)
            ? `This ${LOOSE}. Keep it as “const name: unknown” and test it.`
            : 'This holds values of no known type. Say what it holds, such as new Map<string, number>().',
        });
    } else if (ts.isParameter(n) && !n.type) name(n.name);
    else if (ts.isBindingElement(n)) {
      let root: ts.Node = n;
      while (ts.isBindingElement(root) || ts.isBindingName(root)) root = root.parent;
      if (!ts.isVariableDeclaration(root) || !root.initializer) name(n.name);
    } else if (ts.isVariableDeclaration(n) && ts.isForOfStatement(n.parent.parent)) name(n.name);
    ts.forEachChild(n, go);
  };
  go(file);
  return found;
}

const NOT_THERE = /^Cannot find name '([^']+)'\. Do you need/;
/** What the checker says, without advice about things that a plugin does not have. */
export function said(d: ts.Diagnostic): string {
  if (d.code === 1294) return 'This is not only a type. Write it in plain JavaScript.';
  let last = d.messageText;
  while (typeof last !== 'string') last = last.next?.[0] ?? last.messageText;
  const first = typeof d.messageText === 'string' ? d.messageText : d.messageText.messageText;
  // Between the first and the last stands only how it got from one to the other.
  const text = (first === last ? first : `${first} ${last}`).replace(/\s+/g, ' ');
  const [, name] = NOT_THERE.exec(text) ?? [];
  return name
    ? `“${name}” is not there for a plugin. It has only the language, and nothing of a browser or of Node.`
    : text;
}

/** In the order of the text, each place once, as places in the box. */
export function inBox(all: Fault[], { back }: Whole, length: number): Fault[] {
  const seen = new Set<string>();
  return all
    .map(({ from, to, text }) => {
      const start = Math.min(back(from), length);
      return { from: start, to: Math.min(Math.max(back(to), start), length), text };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to)
    .filter(({ from, text }) => !seen.has(`${from} ${text}`) && seen.add(`${from} ${text}`));
}
