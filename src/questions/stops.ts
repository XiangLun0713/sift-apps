import type { Mark } from '../api';
import type { Question, Unsure } from '../api/questions';
import type { RawPr } from '../model';
import type { Place, Stop } from '../reading';

/** One question on one version of the code, as an answer remembers it. Only a number, so that no words of it are kept. */
export const nameOf = (q: Question) => short(`${q.path}:${q.line}:${q.question}`);
/** The same question also after a push that moved its line. */
export const wordingOf = (q: Question) => short(`${q.path}:${q.question}`);
const short = (text: string) => [...text].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7).toString(36);

/** A question that was fine is a comment Claude would have sent and you did not want. */
export const finesOf = (questions: Question[], fine: string[]): Mark[] =>
  questions.flatMap((q) =>
    q.comment && fine.includes(nameOf(q))
      ? [{ what: 'drop', note: { path: q.path, was: q.comment, text: q.comment } }]
      : [],
  );

const DOUBT = /^\s*(?:unsure|not sure)\b[\s:,.]*/i;
/**
 * The lines the author said they are not sure about. They say so on GitHub, in an open comment on a line of their own
 * PR that starts with "Unsure".
 */
export const doubtsOf = (raw: RawPr): (Unsure & { thread: string })[] =>
  raw.reviewThreads.nodes.flatMap((t) => {
    const first = t.comments.nodes[0];
    if (t.isResolved || !t.line || !first?.author || first.author.login !== raw.author?.login) return [];
    if (!DOUBT.test(first.bodyText)) return [];
    const say = first.bodyText.replace(DOUBT, '').trim() || first.bodyText.trim();
    return [{ path: t.path, line: t.line, say, thread: t.id }];
  });

/**
 * What to go through: the doubts, then the places no question covers. A possible bug always stays, because a question
 * about the same lines may be about something else. A drafted comment covers nothing, so no place goes when one comes.
 */
export function stopsOf(doubts: (Omit<Stop, 'why'> & { question: string; asked: boolean })[], places: Place[]): Stop[] {
  const covered = (p: Place) =>
    doubts.some((q) => q.asked && q.path === p.path && q.line < p.line + p.lines && p.line < q.line + q.lines);
  return [
    ...doubts.map(({ id, path, line, lines, question }) => ({ id, path, line, lines, why: question })),
    ...places.filter((p) => p.bug || !covered(p)),
  ];
}
