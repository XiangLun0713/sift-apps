import { type Line, toLines } from '../patch';
import type { Side } from '../talk';

/** Lines next to each other on one side. `start` is only there when it is more than one. */
export type Span = { start?: number; line: number };

const numberOn = (l: Line, side: Side) => (side === 'LEFT' ? (l.type === '+' ? 0 : l.old) : l.type === '-' ? 0 : l.new);
/** The lines of each part of the patch that has this one, on its side. GitHub takes no comment that goes past it. */
function partWith(patch: string, side: Side, line: number): Line[] {
  let part: Line[] = [];
  for (const l of [...toLines(patch), { gap: '' }])
    if (!('gap' in l)) part.push(l);
    else if (part.some((x) => numberOn(x, side) === line)) return part.filter((x) => numberOn(x, side));
    else part = [];
  return [];
}
/** From the line you began at to another one, or to the last that can still go with it. */
export function spanOf(patch: string, side: Side, from: number, to: number): Span {
  const all = partWith(patch, side, from).map((l) => numberOn(l, side));
  if (!all.length) return { line: from };
  const end = Math.max(all[0]!, Math.min(all.at(-1)!, to));
  const [start, line] = [Math.min(from, end), Math.max(from, end)];
  return start === line ? { line } : { start, line };
}
/** The code on these lines as it is now. Null when not all of it is in the patch. */
export function codeOn(patch: string, { start, line }: Span): string | null {
  const first = start ?? line;
  const all = partWith(patch, 'RIGHT', line).filter((l) => l.new >= first && l.new <= line);
  return all.length === line - first + 1 ? all.map((l) => l.text).join('\n') : null;
}
export const sayLines = ({ start, line }: Span) =>
  !line ? 'whole file' : start ? `lines ${start} to ${line}` : `line ${line}`;

const BLOCK = /^ {0,3}(`{3,}|~{3,})\s*suggestion\s*$/m;
export const suggests = (text: string) => BLOCK.test(text);
/** Code that takes the place of the lines, as GitHub reads it. The signs around it are more than any in the code. */
export function suggestion(code: string): string {
  const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}suggestion\n${code}\n${fence}`;
}
/** A comment with the code put in below its words, and where that code is, so it can be changed at once. */
export function withSuggestion(text: string, code: string) {
  const words = text.trim() ? `${text.trimEnd()}\n\n` : '';
  const block = suggestion(code);
  const from = words.length + block.indexOf('\n') + 1;
  return { text: words + block, from, to: from + code.length };
}
/** A comment in a few words, for a list. */
export const inShort = (text: string) =>
  text
    .replace(/^ {0,3}([`~]{3,})\s*suggestion\s*\n[\s\S]*?(?:^ {0,3}\1\s*$|$(?![\s\S]))/m, 'Suggests other code.')
    .trim();
/** Where the lines are after a push. Null when they are not all there one after the other. */
export function moveSpan({ start, line }: Span, move: (n: number) => number | null): Span | null {
  const end = move(line);
  if (end === null) return null;
  for (let n = start ?? line; n < line; n++) if (move(n) !== end - line + n) return null;
  return start ? { start: end - line + start, line: end } : { line: end };
}
