import type { Question } from '../api/questions';
import type { Odd } from '../gaps/odd';
import { marked, type Note } from '../talk';
import { nameOf, wordingOf } from './stops';

/** Something in this PR that only you can answer. Claude asked it, or drafted a comment about it, or both on the same lines. */
export type Doubt = {
  id: string;
  /** Empty when it is about the whole PR. */
  path: string;
  line: number;
  lines: number;
  /** What it is about, and what follows from it. */
  question: string;
  why: string;
  unsure?: string;
  /** Asked by a fixed rule and not by Claude. */
  odd?: Odd;
  /** The question itself, with its name in what you let go before. */
  asked?: Question & { name: string };
  /** What Claude drafted here. It is posted only once it is `note` too. */
  draft?: Note;
  /** What your review says about it: Claude's words, or a comment of your own in their place. */
  note?: Note;
  /** `told` goes to the author when you post, `gone` does not. */
  answer: 'told' | 'gone' | null;
};

/** A question, by Claude or by a rule, which brings a name for its place. */
export type Raised = Question & { id?: string; odd?: Odd };

const bare = (text: string) => text.replace(/^\[\w\] /, '');
/** What a drafted comment said before anyone changed it, so that the name of a doubt stays as it was. */
const drafted = (n: Note) => bare(n.was ?? n.text);
const isAbout = (n: Note, q: Question) =>
  n.path === q.path && n.side === 'RIGHT' && !!n.line && n.line >= q.line && (n.start ?? n.line) < q.line + q.lines;

/**
 * The questions, then what Claude drafted on other lines. A comment on the lines of a question is the same doubt, so you
 * answer it once. One that comes after you let its question go opens it again, because that is news. An answer you
 * gave to a comment alone does not count for a question that comes later. While the draft is `stale`, its lines say
 * nothing about the questions, which are about the new code.
 */
export function toDoubts(questions: Raised[], notes: Note[], gone: string[], stale = false): Doubt[] {
  const names = new Set(questions.map(nameOf));
  // A comment whose question went with a push is still in your review, so it has to be something you can answer.
  const drafts = notes.filter((n) => n.by && !(n.asks && names.has(n.asks)));
  const isOpen = (n: Note) => n.keep === undefined && !notes.some((own) => own.asks === n.id);
  const taken = new Set<Note>();
  const answerOf = (draft: Note | undefined, note: Note | undefined, letGo: boolean): Doubt['answer'] =>
    note?.text.trim() ? 'told' : (draft ? draft.keep === false : letGo) ? 'gone' : null;
  /** Your comment to a question whose line moved with a push. It has to be on that very line, or another question could count as told. */
  const moved = (q: Raised) =>
    stale
      ? undefined
      : notes.find(
          (n) =>
            !n.by &&
            !!n.about &&
            !names.has(n.asks ?? '') &&
            n.path === q.path &&
            n.line === q.line &&
            n.about === wordingOf(q),
        );
  const inReview = (draft: Note) => notes.find((n) => n.asks === draft.id) ?? (draft.keep ? draft : undefined);
  const asked = questions.map((q, i): Doubt => {
    const name = nameOf(q);
    const said = notes.find((n) => n.asks === name) ?? moved(q);
    // What you already told the author stands, so a comment that comes later is a doubt of its own. A rule asks about one
    // thing only, so what Claude says on its lines is never the same.
    const near = said || stale || q.odd ? [] : drafts.filter((n) => !taken.has(n) && isAbout(n, q));
    const draft = near.find((n) => n.about === wordingOf(q)) ?? near.find(isOpen);
    if (draft) taken.add(draft);
    const note = draft ? inReview(draft) : said;
    const { path, line, lines, question, why, unsure, odd } = q;
    const about = { path, line, lines, question, why, ...(unsure ? { unsure } : {}), ...(odd ? { odd } : {}) };
    return {
      ...about,
      id: q.id ?? `ask${i}`,
      asked: { ...q, name },
      draft,
      note,
      answer: answerOf(draft, note, gone.includes(name)),
    };
  });
  const others = drafts.filter((n) => !taken.has(n));
  return [
    ...asked,
    ...others.map((n): Doubt => {
      const note = inReview(n);
      const from = n.start ?? n.line;
      return {
        // On a line the comment has a card of its own next to it. One on the whole PR is only that card.
        id: n.path ? `on-${n.id}` : n.id,
        path: n.path ?? '',
        line: from,
        lines: n.line - from + 1,
        question: drafted(n),
        why: n.why ?? '',
        draft: n,
        note,
        answer: answerOf(n, note, false),
      };
    }),
  ];
}

/** Whether you wrote these words, or changed them. They are never thrown away without a way back. Those of a rule are yours only once you did. */
export const isYours = (n: Note) => !!n.text.trim() && marked(n) !== n.was;
/** Whether a comment stands for one of these doubts. The others are your own, on lines nobody asked about. */
export const belongs = (n: Note, all: Doubt[]) => all.some((d) => d.note?.id === n.id || d.draft?.id === n.id);
