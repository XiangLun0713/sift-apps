import ts from 'typescript';
import { HEAD, NAME, parse } from './whole';

const OPTIONS: ts.CompilerOptions = { target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext, allowJs: true };
type Range = [from: number, to: number];

/** The parts of the code that are only types. */
function typesIn(file: ts.SourceFile): Range[] {
  const found: Range[] = [];
  /** From < to >. */
  const angles = (all: ts.NodeArray<ts.Node> | undefined) => {
    if (all) found.push([all.pos - 1, file.text.indexOf('>', all.end) + 1]);
  };
  const go = (n: ts.Node) => {
    if (ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return void found.push([n.getStart(file), n.end]);
    if (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionLike(n)) {
      // The colon stands right before the type.
      if (n.type) found.push([n.type.pos - 1, n.type.end]);
      if (ts.isParameter(n) && n.questionToken) found.push([n.questionToken.getStart(file), n.questionToken.end]);
      if (ts.isFunctionLike(n)) angles(n.typeParameters);
    }
    if (ts.isAsExpression(n) || ts.isSatisfiesExpression(n)) found.push([n.expression.end, n.end]);
    if (ts.isCallExpression(n) || ts.isNewExpression(n) || ts.isTaggedTemplateExpression(n)) angles(n.typeArguments);
    ts.forEachChild(n, (c) => {
      if (!ts.isTypeNode(c)) go(c);
    });
  };
  go(file);
  return found;
}

/** The code without its first words and without the sign at its end, or nothing when it cannot be read. */
function plain(text: string, fileName: string): { code: string; signs: string } | null {
  const made = ts.transpileModule(text, { fileName, compilerOptions: OPTIONS, reportDiagnostics: true });
  if (made.diagnostics?.length) return null;
  const start = made.outputText.indexOf(`const ${NAME} = `) + `const ${NAME} = `.length;
  const code = made.outputText.slice(start).trimEnd().replace(/;$/, '');
  const read = ts.createScanner(ts.ScriptTarget.ES2024, true, ts.LanguageVariant.Standard, code);
  const signs: string[] = [];
  while (read.scan() !== ts.SyntaxKind.EndOfFileToken) signs.push(read.getTokenText());
  return { code, signs: signs.join(' ') };
}

/**
 * The plain JavaScript of a plugin that has no mistake in it. Types become spaces, so each line keeps its number and what
 * the engine says about a line is true for the source. The compiler checks that nothing else changed. Where it finds
 * that something did, its own JavaScript is taken, in which lines can have moved.
 */
export function strip(source: string): string | null {
  const text = HEAD + source;
  const right = plain(text, 'plugin.ts');
  if (!right) return null;
  const file = parse(text);
  const [all] = file.statements;
  const code = text.split('');
  /** An arrow has to stand on the line of the bracket before it, so with a type of several lines the bracket moves down. */
  const moved: number[] = [];
  const brackets = (n: ts.Node) => {
    if (ts.isArrowFunction(n) && n.type && /[\r\n]/.test(text.slice(n.type.pos, n.equalsGreaterThanToken.pos))) {
      code[text.lastIndexOf(')', n.type.pos)] = ' ';
      moved.push(n.equalsGreaterThanToken.getStart(file) - 1);
    }
    ts.forEachChild(n, brackets);
  };
  brackets(file);
  const ends: Range[] = all && text[all.end - 1] === ';' ? [[all.end - 1, all.end]] : [];
  for (const [from, to] of [...typesIn(file), ...ends])
    for (let i = from; i < to; i++) if (!/[\r\n]/.test(code[i]!)) code[i] = ' ';
  for (const at of moved) code[at] = ')';
  const mine = code.join('').slice(HEAD.length).trimEnd();
  // As plain JavaScript, in which a type that was left behind is an error.
  return plain(`const ${NAME} = ${mine}`, 'plugin.js')?.signs === right.signs ? mine : right.code;
}
