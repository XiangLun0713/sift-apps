import type { Puzzle, Puzzles } from '../api';

/** A line by its number, or that nothing is wrong. */
export type Answer = number | 'nothing';
export type Play = { tries: number; said: string; over: boolean };
export const BEGIN: Play = { tries: 2, said: '', over: false };
/** With fewer than this, Sift says that they are few. */
const FEW = 10;

const STOOD = 'Nobody has changed these lines for three months or more. That is a good sign, and no proof.';
const listed = (all: number[]) =>
  `${all.length > 1 ? 'lines' : 'line'} ${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ` : ''}${all.at(-1)}`;

/** What the answer was, in one or two sentences. */
export function answerOf({ wrong, why }: Puzzle) {
  if (!wrong.length) return `Nothing is known to be wrong here. ${STOOD}`;
  return `It was ${listed(wrong)}.${why ? ` The fix said: “${why}”.` : ''}`;
}
/** One answer. Two tries, and nothing is counted. */
export function answer(p: Puzzle, a: Answer, { tries }: Play): Play {
  const right = a === 'nothing' ? !p.wrong.length : p.wrong.includes(a);
  if (right) return { tries, said: p.wrong.length ? `Yes. ${answerOf(p)}` : `Yes. ${STOOD}`, over: true };
  if (tries > 1) {
    const not = a === 'nothing' ? 'Something here was fixed later.' : `Not line ${a}.`;
    return { tries: tries - 1, said: `${not} One more try.`, over: false };
  }
  return { tries: 0, said: answerOf(p), over: true };
}

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
/** How much there was to look at. It says so when that is little. */
export function supply({ folder, looked, puzzles }: Puzzles): string {
  if (!folder) return 'Sift makes these from your own copies of the code, and does not know yet where they are.';
  if (!looked.length) return 'None of the repositories you allow has a copy in your folder.';
  const fixes = looked.reduce((n, l) => n + l.fixes, 0);
  const where = count(looked.length, 'repository', 'repositories');
  const seen = `Sift looked at ${count(fixes, 'old fix', 'old fixes')} in ${where}.`;
  if (!puzzles.length) return `${seen} None is clear enough for a puzzle yet. New fixes can change that.`;
  const made = `${count(puzzles.length, 'puzzle', 'puzzles')} came of it`;
  return puzzles.length < FEW ? `${seen} Only ${made}, which is few. New fixes bring more.` : `${seen} ${made}.`;
}
