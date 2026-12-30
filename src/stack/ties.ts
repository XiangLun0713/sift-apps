import { kindOf } from '../risk';
import type { Note } from '../talk';
import type { Over, StackFile, Whole } from './whole';

export const oversOf = (f: StackFile): Over[] => f.pieces.flatMap((p) => p.over);

/** An empty line or a bracket says nothing about whether two PRs belong together. */
const tells = ({ line }: Over) => /\w/.test(line.text);

/**
 * Which layer is not to go in without which higher one, and how many of its lines that one changes again. You read the
 * finished code, but main can stop halfway, and then holds the lines that you never approved of.
 */
export function tiesOf({ files, undone }: Whole): Map<number, Map<number, number>> {
  const ties = new Map<number, Map<number, number>>();
  for (const f of [...files, ...undone]) {
    if (kindOf(f.path) === 'generated') continue;
    for (const o of oversOf(f).filter(tells)) {
      const by = ties.get(o.line.from) ?? new Map<number, number>();
      by.set(o.next.from, (by.get(o.next.from) ?? 0) + 1);
      ties.set(o.line.from, by);
    }
  }
  return ties;
}

/** Names in a row, as you say them. */
export const and = (all: string[]) =>
  all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
/** What an approval says when it counts only with others. The numbers are those of the higher PRs. */
export const tieWords = (numbers: number[]) =>
  `Fine only together with ${and(numbers.map((n) => `#${n}`))}, which ${numbers.length === 1 ? 'changes' : 'change'} this code again.`;

const TIE = 'tie';
export const tieNote = (numbers: number[]): Note => ({
  id: TIE,
  path: null,
  line: 0,
  side: 'RIGHT',
  tag: null,
  text: tieWords(numbers),
});
