import type { Opened, Score, Sealed, ToGuess } from '../api';
import { refOf } from '../api';
import type { Item } from '../groups';
import { called, fileKey, type Pr } from '../model';

const sizeOf = (lines: number) => (lines <= 50 ? 'small' : lines <= 400 ? 'medium' : 'large');
/**
 * What a guess is made from. The names are stored, so changing one makes Sift forget what it learnt about it. Who wrote
 * the PR is left out on purpose: that would be a score for people. So is everything you do in Sift before you decide.
 */
export function factsFor(p: Pr): string[] {
  const is = (yes: unknown, fact: string) => (yes ? [fact] : []);
  return [
    `repo:${p.key.split('#')[0]}`,
    `risk:${p.risk}`,
    `size:${sizeOf(p.lines)}`,
    ...p.areas.map((a) => `area:${a}`),
    ...is(p.ci === 'failing', 'failing'),
    ...is(p.raw.isDraft, 'draft'),
    ...is(p.raw.mergeable === 'CONFLICTING', 'conflict'),
    ...is(p.again, 'again'),
    ...is(
      p.raw.reviewThreads.nodes.some((t) => !t.isResolved),
      'open threads',
    ),
    ...is(p.reading?.hold, 'hold'),
    ...is(
      p.reading?.places.some((x) => x.why.startsWith('Possible bug: ')),
      'bug',
    ),
  ];
}

/** Without its files a PR has no facts yet. */
export const toGuess = (prs: Pr[], looked: string[]): ToGuess[] =>
  prs
    .filter((p) => p.files)
    .map((p) => ({
      pr: refOf(p.raw),
      commit: p.raw.headRefOid,
      facts: factsFor(p),
      looked: looked.includes(fileKey(p.raw)),
    }));

/** How sure Sift is about each item of the list. A stack goes by the PR it is least sure of. */
export function sureOf(items: Item[], sealed: Record<string, Sealed>): Record<string, number> {
  return Object.fromEntries(
    items.flatMap((i) => {
      const shut = i.prs.map((p) => sealed[fileKey(p.raw)]).filter((s) => s && !s.opened);
      return shut.length ? [[i.id, Math.min(...shut.map((s) => s!.sure))] as const] : [];
    }),
  );
}

/** What Sift says about a guess that is open. */
export const openedWords = ({ guessed, decided }: Opened) =>
  guessed === decided
    ? 'Sift had guessed that.'
    : `Sift had guessed you would ${guessed === 'approve' ? 'approve' : 'comment'}.`;
export const toastWords = (o: Opened) => `${called(o.pr)}: ${openedWords(o)}`;

/** Whether the guesses are worth anything yet, in plain words. */
export function verdictOn({ last, right, always, enough, beats }: Score): string {
  if (last.length < enough)
    return `It is too early to say if the guesses are any good. That takes ${enough} reviews, and you have ${last.length}.`;
  const rest = 'so the list can go by “What Sift can’t guess”.';
  if (beats) return `The guesses are better than that, ${rest}`;
  return `The guesses are ${right === always ? 'no better than that' : 'worse than that'}, so Sift does not order your list by them.`;
}
