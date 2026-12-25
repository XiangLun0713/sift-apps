import type { PhoneAnswer } from '../api';
import type { Question } from '../api/questions';
import type { Pr } from '../model';
import { nameOf } from '../questions/stops';
import { noteFor } from '../questions/useAnswers';
import type { Draft, Note } from '../talk';

export type Taken = { fine: string } | { note: Omit<Note, 'id'> } | { held: string } | 'same';

/**
 * What to do with an answer from the phone. It was given on one version of the code, maybe hours ago, so everything it
 * rests on is looked at again. One that no longer fits is held back, and you hear why.
 */
export function take(
  a: PhoneAnswer,
  pr: Pr | undefined,
  now: { done: boolean; draft: Draft | undefined; fine: string[]; questions: Question[] },
): Taken {
  if (pr?.raw.state !== 'OPEN') return { held: 'It is no longer in your queue.' };
  if (now.done) return { held: 'You had already sent your review.' };
  const { headRefOid } = pr.raw;
  if (a.commit !== headRefOid) return { held: 'The author has pushed new code since.' };
  if (now.draft?.commit && now.draft.commit !== headRefOid) return { held: 'Your draft is still on older code.' };
  const q = now.questions.find((x) => nameOf(x) === a.question);
  if (!q) return { held: 'The question is no longer there.' };
  const asked = now.draft?.notes.some((n) => n.asks === a.question);
  if (asked && a.say === 'ask') return 'same';
  if (asked || (a.say === 'ask' && now.fine.includes(a.question)))
    return { held: 'You had answered it differently on this Mac.' };
  if (a.say === 'fine') return now.fine.includes(a.question) ? 'same' : { fine: a.question };
  const text = a.text.trim();
  const note = noteFor(q);
  if (text && !note.text) return { note: { ...note, text } };
  return note.text ? { note } : { held: 'It had no words to ask with.' };
}
