/** A made-up queue as large as the largest real ones, for `speed.spec.ts`. */
import type { ChangedFile } from '../src/model';
import { brief, HEAD, keyOf, pull, type World } from './world';

const HUNK = 20;
/** A file whose lines all change, in blocks with unchanged lines around them. */
function rewritten(path: string, lines: number, what: string): ChangedFile {
  const patch: string[] = [];
  for (let from = 0; from < lines; from += HUNK) {
    const numbers = Array.from({ length: Math.min(HUNK, lines - from) }, (_, i) => from + i);
    const line = (n: number) => `const ${what}${n} = compute(input.${what}, { tries: ${n}, name: 'value ${n}' });`;
    const at = from * 2 + 1;
    patch.push(
      `@@ -${at},${numbers.length + 2} +${at},${numbers.length + 2} @@ function ${what}Block${from}() {`,
      ' // before',
      ...numbers.map((n) => `-  ${line(n)}`),
      ...numbers.map((n) => `+  ${line(n).replace('= compute', '= await compute')}`),
      ' // after',
    );
  }
  return { path, status: 'modified', add: lines, del: lines, patch: patch.join('\n') };
}

export const LARGE = 'Rewrite every form';
export const small = (n: number) => `Small change ${n}`;
/** How many questions Claude has about the large PR. Those are the places you go through. */
export const PLACES = 5;
const FILES = 50;
export const ROWS = 80;
/** Each rewritten line counts twice, as removed and as added: 5,000 changed lines. */
const LINES = 50;

/** Each small PR is as large as the next, so that every step in the list is the same work. */
const made = Array.from({ length: ROWS }, (_, i) =>
  pull(
    100 + i,
    i ? small(i) : LARGE,
    i
      ? Array.from({ length: 6 }, (_f, f) => rewritten(`src/small${i}/part${f}.ts`, 40, `part${f}_`))
      : Array.from({ length: FILES }, (_f, f) => rewritten(`src/forms/form${f}.ts`, LINES, `form${f}_`)),
    { createdAt: new Date(Date.UTC(2026, 0, 1, i)).toISOString() },
  ),
);

/** Tells the story of this queue in place of the usual one. */
export function large(w: World) {
  w.queue.queue.asked = made.map((m) => m.pr);
  w.queue.queue.mine = [];
  w.queue.briefs = Object.fromEntries(made.map((m) => [keyOf(m.pr), brief()]));
  // Spread over the whole of the large PR, so that going from one to the next crosses many files.
  w.questions.all = Array.from({ length: PLACES }, (_, i) => ({
    path: `src/forms/form${(i * FILES) / PLACES}.ts`,
    line: 10,
    lines: 3,
    question: 'What happens when all tries fail?',
    why: 'The form waits for the last one.',
    comment: 'What happens when all tries fail?',
  }));
  w.queue.checks = {};
  w.files = Object.fromEntries(made.map((m) => [`${keyOf(m.pr)}@${HEAD}`, m.files]));
}
