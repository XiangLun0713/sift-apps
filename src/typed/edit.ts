import type { State } from './history';
import type { Fault } from './rules';

const STEP = '  ';
const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;

/** A new line that starts where this one does, or a step further after an opening bracket. */
export function newLine({ text, from, to }: State): State {
  const line = text.slice(lineStart(text, from), from);
  const gap = /^\s*/.exec(line)![0];
  const opens = /[([{]\s*$/.test(line);
  const closes = opens && /^[)\]}]/.test(text.slice(to));
  const put = `\n${gap}${opens ? STEP : ''}`;
  const at = from + put.length;
  return { text: `${text.slice(0, from)}${put}${closes ? `\n${gap}` : ''}${text.slice(to)}`, from: at, to: at };
}

/** `Tab`: a step to the right at the cursor, or for all lines that are chosen. */
export function indent({ text, from, to }: State): State {
  if (from === to) return { text: text.slice(0, from) + STEP + text.slice(to), from: from + 2, to: to + 2 };
  const start = lineStart(text, from);
  const lines = text.slice(start, to).split('\n');
  const moved = lines.map((l) => (l ? STEP + l : l)).join('\n');
  const more = moved.length - (to - start);
  return { text: text.slice(0, start) + moved + text.slice(to), from: from + (lines[0] ? 2 : 0), to: to + more };
}

/** `⇧Tab`: a step to the left, for the line of the cursor or all that are chosen. */
export function outdent({ text, from, to }: State): State {
  const start = lineStart(text, from);
  const next = text.indexOf('\n', to);
  const end = next < 0 ? text.length : next;
  const lines = text.slice(start, end).split('\n');
  const moved = lines.map((l) => l.replace(/^ {1,2}/, ''));
  const first = lines[0]!.length - moved[0]!.length;
  const less = end - start - moved.join('\n').length;
  const at = Math.max(start, from - first);
  return { text: text.slice(0, start) + moved.join('\n') + text.slice(end), from: at, to: Math.max(at, to - less) };
}

/** Moves what was found in an older text to where it stands now. What touches the change is left out. */
export function follow(faults: Fault[], was: string, now: string): Fault[] {
  if (was === now) return faults;
  const least = Math.min(was.length, now.length);
  let start = 0;
  while (start < least && was[start] === now[start]) start++;
  let end = 0;
  while (end < least - start && was[was.length - 1 - end] === now[now.length - 1 - end]) end++;
  const more = now.length - was.length;
  return faults.flatMap((f) => {
    if (f.to < start) return [f];
    return f.from > was.length - end ? [{ ...f, from: f.from + more, to: f.to + more }] : [];
  });
}

export const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;
