import ts from 'typescript';
import { banned, type Fault, inBox, loose, said } from './rules';
import { strip } from './strip';
import { HEAD, NAME, parse, type Whole, whole } from './whole';

/** `code` is the plain JavaScript, also of a plugin with faults, as long as it can be read. */
export type Checked = { faults: Fault[]; code: string | null };
/** Something that fits here. `from` and `to` are what it takes the place of. */
export type Offer = { name: string; put: string; from: number; to: number; type: string };
export type Tip = { from: number; to: number; type: string; about: string };
export type Made = Checked & { source: string; from: number; to: number };
export type Checker = ReturnType<typeof makeChecker>;

const PLUGIN = 'plugin.ts';
/** The same code with nothing put in, so that what is formatted is only what stands in the box. */
const PLAIN = 'plain.ts';
const TYPES = 'plugin.d.ts';
const LIB = 'lib.es2024.d.ts';
const MOST = 200;
/** How many of them say their type. Each costs a moment. */
const TYPED = 40;
const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2024,
  module: ts.ModuleKind.ESNext,
  lib: [LIB],
  types: [],
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  noImplicitReturns: true,
  noImplicitOverride: true,
  noFallthroughCasesInSwitch: true,
  allowUnreachableCode: false,
  allowUnusedLabels: false,
  // What is not only a type could not be taken out.
  erasableSyntaxOnly: true,
};
const FORMAT: ts.FormatCodeSettings = {
  ...ts.getDefaultFormatCodeSettings('\n'),
  indentSize: 2,
  tabSize: 2,
  semicolons: ts.SemicolonPreference.Insert,
};
/** Never offered, because each of them is an error in a plugin. */
const NEVER = new Set(
  `${NAME} any as import export declare namespace module enum require global globalThis eval Intl abstract private protected public package accessor`.split(
    ' ',
  ),
);

/** What stands behind the name, such as `(index: number) => string`. */
function short(text: string, name: string): string {
  const line = text.split('\n').findLast((l) => l.includes(name)) ?? '';
  const at = line.indexOf(name);
  return line
    .slice(at + name.length)
    .replace(/^\??:? /, '')
    .replace(/ \(\+\d+ overloads?\)$/, '');
}

/** Knows every type in a plugin. It reads the text and never runs it. `files` is all there is for it to read. */
export function makeChecker(files: Record<string, string>) {
  let source = '';
  let version = 0;
  let now: Whole = whole('');
  const read = (name: string) => {
    const file = name.split('/').pop()!;
    if (file === PLUGIN) return now.text;
    return file === PLAIN ? HEAD + source : files[file];
  };
  const service = ts.createLanguageService({
    getCompilationSettings: () => OPTIONS,
    getScriptFileNames: () => [TYPES, PLUGIN],
    getScriptVersion: (name) => (name === PLUGIN || name === PLAIN ? String(version) : '0'),
    getScriptSnapshot: (name) => {
      const text = read(name);
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: () => LIB,
    fileExists: (name) => read(name) !== undefined,
    readFile: read,
  });
  const take = (next: string) => {
    if (next === source && version) return;
    source = next;
    now = whole(next);
    version++;
  };
  const program = () => {
    const all = service.getProgram()!;
    const file = all.getSourceFile(PLUGIN)!;
    // Comments such as @ts-ignore, which would switch the checker off for a line.
    (file as unknown as { commentDirectives: undefined }).commentDirectives = undefined;
    return { file, types: all.getTypeChecker() };
  };

  function check(text: string): Checked {
    take(text);
    if (!text.trim()) return { faults: [], code: null };
    const { file, types } = program();
    const faults = (all: readonly ts.Diagnostic[]) =>
      all.map((d) => ({ from: d.start ?? 0, to: (d.start ?? 0) + (d.length ?? 0), text: said(d) }));
    const unread = faults(service.getSyntacticDiagnostics(PLUGIN));
    if (unread.length) return { faults: inBox(unread, now, text.length), code: null };
    const own = banned(file);
    const typed = faults(service.getSemanticDiagnostics(PLUGIN));
    const all = [...own, ...typed];
    return {
      faults: inBox(all.length ? all : loose(file, types), now, text.length),
      code: strip(text),
    };
  }

  /** Whether a value of each name would fit at this place, when the place says what it wants. */
  function wanted(at: number): (name: string) => boolean {
    const { file, types } = program();
    let place = at;
    while (/\s/.test(now.text[place - 1] ?? '')) place--;
    let node: ts.Node = file;
    let type: ts.Type | undefined;
    for (let next: ts.Node | undefined = file; next;) {
      node = next;
      const here: ts.Node[] = [];
      ts.forEachChild(node, (c) => {
        if (c.pos <= place && place <= c.end) here.push(c);
      });
      // A value that is not written yet has no letters.
      const inner = here.find((c) => c.pos === c.end) ?? here[0];
      next = inner;
      if (next && ts.isExpression(next)) type = types.getContextualType(next) ?? type;
    }
    if (!type || type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return () => false;
    const names = new Map(types.getSymbolsInScope(node, ts.SymbolFlags.Variable).map((s) => [s.name, s]));
    const words: Record<string, ts.Type> = {
      true: types.getTrueType(),
      false: types.getFalseType(),
      null: types.getNullType(),
    };
    return (name) => {
      const own = names.get(name);
      const made = own?.valueDeclaration;
      // A name has no value yet in its own first line.
      if (made?.getSourceFile() === file && ts.isVariableDeclaration(made) && made.pos <= place && place <= made.end)
        return false;
      const has = words[name] ?? (own && types.getTypeOfSymbolAtLocation(own, node));
      return !!has && !(has.flags & ts.TypeFlags.Any) && types.isTypeAssignableTo(has, type);
    };
  }

  /** What could stand at this place. Without `all`, only when something is typed there or the place takes only a few. */
  function list(text: string, at: number, all: boolean): Offer[] {
    take(text);
    const place = now.into(at);
    const found = service.getCompletionsAtPosition(PLUGIN, place, {
      includeCompletionsWithInsertText: false,
      quotePreference: 'single',
    });
    if (!found) return [];
    const word = /[\w$]*$/.exec(text.slice(0, at))![0].length;
    const rest = /^[\w$]*/.exec(text.slice(at))![0].length;
    const span = (e: ts.CompletionEntry) => {
      const s = e.replacementSpan ?? found.optionalReplacementSpan;
      return s ? { from: now.back(s.start), to: now.back(s.start + s.length) } : { from: at - word, to: at + rest };
    };
    const fits = wanted(place);
    return found.entries
      .filter((e) => !NEVER.has(e.name) && !e.kindModifiers?.includes('deprecated'))
      .map((e) => ({ e, ...span(e), first: fits(e.name) || e.kind === ts.ScriptElementKind.string }))
      .filter(({ e, from, first }) => {
        const part = text.slice(from, at).toLowerCase();
        const name = e.name.toLowerCase();
        if (!part && !all) return e.sortText <= '12' || first;
        return name.startsWith(part) || (!!part && !/^['"]/.test(part) && name.startsWith(`'${part}`));
      })
      .sort(
        (a, b) =>
          Number(b.first) - Number(a.first) ||
          a.e.sortText.localeCompare(b.e.sortText) ||
          a.e.name.localeCompare(b.e.name, 'en'),
      )
      .slice(0, MOST)
      .map(({ e, from, to }, i) => {
        const more =
          i < TYPED && e.kind !== ts.ScriptElementKind.keyword && e.kind !== ts.ScriptElementKind.string
            ? service.getCompletionEntryDetails(PLUGIN, place, e.name, undefined, e.source, undefined, e.data)
            : undefined;
        const type = more ? short(ts.displayPartsToString(more.displayParts), e.name) : '';
        return { name: e.name, put: e.insertText ?? e.name, from, to, type };
      });
  }

  /** What stands at this place, and its type. */
  function tip(text: string, at: number): Tip | null {
    take(text);
    const place = now.into(at);
    const info = service.getQuickInfoAtPosition(PLUGIN, place);
    if (info) {
      const { start, length } = info.textSpan;
      return {
        from: now.back(start),
        to: now.back(start + length),
        type: ts
          .displayPartsToString(info.displayParts)
          .replace(/^\((?:parameter|property|method|local (?:const|let|var))\) /, ''),
        about: ts.displayPartsToString(info.documentation),
      };
    }
    // A value written out has no name to ask about, but the place it stands in can say what fits.
    const { file, types } = program();
    let node: ts.Node | undefined = file;
    for (let next: ts.Node | undefined = file; next;) {
      node = next;
      next = ts.forEachChild(node, (c) => (c.getStart(file) <= place && place < c.end ? c : undefined));
    }
    const word = node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword;
    if (!ts.isExpression(node) || !(word || ts.isLiteralExpression(node))) return null;
    const own = types.typeToString(types.getBaseTypeOfLiteralType(types.getTypeAtLocation(node)));
    const wants = types.getContextualType(node);
    const fits = wants ? types.typeToString(wants, undefined, ts.TypeFormatFlags.InTypeAlias) : own;
    return {
      from: now.back(node.getStart(file)),
      to: now.back(node.end),
      type: `${node.getText(file)}: ${own}`,
      about: fits === own ? '' : `Here fits ${fits}`,
    };
  }

  /** The same code with its spaces and line ends in order, and where the cursor is then. Code that cannot be read stays as it is. */
  function format(text: string, from: number, to: number) {
    take(text);
    if (!text.trim() || service.getSyntacticDiagnostics(PLUGIN).length) return { source: text, from, to };
    let next = text;
    const at = [from, to];
    const edits = service.getFormattingEditsForDocument(PLAIN, FORMAT).filter((e) => e.span.start >= HEAD.length);
    const change = (start: number, length: number, put: string) => {
      const end = start + length;
      next = next.slice(0, start) + put + next.slice(end);
      for (const [i, a] of at.entries())
        // What comes in right at the cursor comes after it.
        if (a >= end && a > start) at[i] = a + put.length - length;
        else if (a > start) at[i] = start + Math.min(a - start, put.length);
    };
    for (const { span, newText } of edits.toSorted((a, b) => b.span.start - a.span.start))
      change(span.start - HEAD.length, span.length, newText);
    // The sign at the end belongs to the statement around the plugin, so whoever wrote it keeps it.
    const end = parse(HEAD + text).statements[0]!.end - HEAD.length;
    if (text[end - 1] !== ';' && next.trimEnd().endsWith(';')) change(next.trimEnd().length - 1, 1, '');
    change(next.trimEnd().length, next.length - next.trimEnd().length, '');
    change(0, next.length - next.trimStart().length, '');
    return { source: next, from: Math.min(at[0]!, next.length), to: Math.min(at[1]!, next.length) };
  }

  return {
    check,
    list,
    tip,
    format,
    /** All that saving needs. */
    make: (text: string, from: number, to: number): Made => {
      const tidy = format(text, from, to);
      return { ...tidy, ...check(tidy.source) };
    },
  };
}
