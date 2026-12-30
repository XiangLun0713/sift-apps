import type { ChangedFile } from '../model';
import { toRows } from '../patch';
import type { Step } from './useSteps';

/** One line of the diff as a bar: how far in it starts and how wide it is, in letters. */
export type Bar = { key: string; path: string; line: number; tone: '' | 'plus' | 'minus'; in: number; wide: number };
const MOST = 24;
const WIDEST = 90;

/** Every line of the diff in order, as bars. */
export const linesOf = (files: ChangedFile[]): Bar[] =>
  files.flatMap((f) => {
    let line = 0;
    return toRows(f.patch ?? '').flatMap((r): Bar[] => {
      if ('gap' in r) return [];
      line = r.right?.new ?? line;
      const side = r.right ?? r.left;
      const text = side?.text.replace(/\t/g, '    ') ?? '';
      const bare = text.trim();
      if (!side || !bare) return [];
      const start = Math.min(48, text.length - text.trimStart().length);
      return [
        {
          key: `${f.path} ${r.at}`,
          path: f.path,
          line,
          tone: side.type === '+' ? 'plus' : side.type === '-' ? 'minus' : '',
          in: start,
          wide: Math.min(WIDEST - start, bare.length),
        },
      ];
    });
  });

/** The nearest bars before and after the part that is lit. The lit lines themselves are the ones `excerpt` shows. */
export function mapOf(lines: Bar[], { path, stop }: Step) {
  const lit = (b: Bar) =>
    b.path === path &&
    (!stop || (b.line >= stop.line - 3 && b.line < stop.line + Math.max(4, Math.min(stop.lines, 34))));
  const from = lines.findIndex(lit);
  if (from < 0) return { before: [], after: lines.slice(0, MOST) };
  const to = lines.findLastIndex(lit) + 1;
  return { before: lines.slice(Math.max(0, from - MOST), from), after: lines.slice(to, to + MOST) };
}
