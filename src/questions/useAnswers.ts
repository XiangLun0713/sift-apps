import { useRef } from 'react';
import type { Question } from '../api/questions';
import type { Notices } from '../app/useNotices';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Review } from '../app/useReview';
import { keyLabel } from '../keys';
import { plain } from '../review';
import { marked, type Note, written } from '../talk';
import { type Doubt, isYours } from './doubts';
import { wordingOf } from './stops';
import type { QuestionState } from './useQuestions';

/** The comment that comes with a question. Null when it has none. Nobody drafted the words of a rule, so they are not marked as Claude's. */
function noteFor(q: Question & { name: string }, byRule: boolean): Omit<Note, 'id'> | null {
  const text = plain(q.comment);
  const note = {
    path: q.path,
    line: q.line,
    side: 'RIGHT',
    tag: 'Q',
    text,
    asks: q.name,
    about: wordingOf(q),
  } as const;
  if (byRule) return { ...note, was: marked({ ...note, id: '' }) };
  const drafted = { ...note, id: '', by: 'claude', keep: true } as const;
  return text ? { ...drafted, was: marked(drafted) } : null;
}
/** What the author would read if you tell them now, or will read. */
export const wordsOf = ({ note, draft, asked }: Doubt) =>
  (note?.text.trim() ? note : draft)?.text ?? (asked ? plain(asked.comment) : '');

/** Both were on screen, so the answer is for both. */
const withQuestion = (q: Question | undefined): Partial<Note> => (q ? { about: wordingOf(q) } : {});

export type Answers = ReturnType<typeof useAnswers>;
/**
 * Going through the doubts. There are three answers: tell the author, let it go, or say it in your own words. None of
 * them posts or approves, and only `letGo` ever makes a doubt smaller.
 */
export function useAnswers(
  { of, all, setFine }: QuestionState,
  { stop }: Pane,
  { goPlace, onward }: Reading,
  { draft, writes, stale, oldCode, put, putBack, edit, remove, goNote, editNote }: Review,
  { say, outbox }: Notices,
) {
  /** What you let go, the newest last, with what your review said about it before. */
  const gone = useRef<{ of: string; id: string; note?: Note; keep?: boolean }[]>([]);
  const find = (id: string) => all.find((d) => d.id === id || d.note?.id === id || d.draft?.id === id);
  const at = find(stop);
  const left = writes ? all.filter((d) => !d.answer) : [];
  /** The first open doubt after this one, or else from the top. */
  const nextAfter = (id: string | undefined) => {
    const from = all.findIndex((d) => d.id === id);
    const open = left.filter((d) => d.id !== id);
    return open.find((d) => all.indexOf(d) > from) ?? open[0];
  };
  const next = () => {
    const d = nextAfter(at?.id) ?? left[0];
    if (d) goPlace(d.id);
  };
  const goOn = ({ id, note, draft: drafted }: Doubt, tells: boolean) => {
    const to = nextAfter(id);
    if (to) return goPlace(to.id);
    onward(
      id,
      all.map((x) => x.id),
    );
    const others = written(draft).filter((n) => n.id !== note?.id && n.id !== drafted?.id).length;
    const comments = others + Number(tells);
    say(
      comments
        ? `Every question is answered. ${keyLabel('confirm')} shows ${comments === 1 ? 'the comment' : `the ${comments} comments`} before you send.`
        : 'Every question is answered. Approving is still up to you.',
    );
  };
  /** Puts Claude's comment in your review and gives its id. Empty when there is none to put there. */
  const take = ({ asked, odd, draft: drafted, note }: Doubt) => {
    if (note) return note.id;
    if (asked) setFine(asked.name, false);
    if (!drafted) {
      const words = asked && noteFor(asked, !!odd);
      return words ? put(words) : '';
    }
    edit(drafted.id, { keep: true, ...withQuestion(asked) });
    return drafted.id;
  };
  const own = (id = stop): boolean => {
    const d = find(id);
    if (!d || !writes) return false;
    if (stale) {
      oldCode();
      return true;
    }
    const { asked, draft: drafted, note } = d;
    if (note && isYours(note)) {
      editNote(note.id, d.id);
      return true;
    }
    // Yours takes the place of Claude's, so the author never reads the same thing twice.
    if (note && note !== drafted) remove(note.id);
    if (drafted) edit(drafted.id, { keep: undefined, ...withQuestion(asked) });
    if (asked) setFine(asked.name, false);
    const { path, start, line } = drafted ?? { path: d.path, start: undefined, line: d.line };
    const box = put({
      path,
      start,
      line,
      side: 'RIGHT',
      tag: null,
      text: '',
      asks: drafted?.id ?? asked!.name,
      ...withQuestion(asked),
    });
    // It takes the cursor by itself.
    if (box) goNote(box, d.id);
    return true;
  };
  const tell = (id: string): void => {
    const d = find(id);
    if (!d || !writes) return;
    if (stale) return oldCode();
    // Without words of Claude's, yours are the only ones there can be.
    if (!wordsOf(d)) return void own(id);
    if (take(d)) goOn(d, true);
  };
  const letGo = (id: string) => {
    const d = find(id);
    if (!d || !writes) return;
    if (stale) return oldCode();
    const { asked, draft: drafted, note } = d;
    const mine = note && isYours(note) ? note : null;
    if (note && note !== drafted) remove(note.id);
    if (drafted) edit(drafted.id, { keep: false, ...withQuestion(asked) });
    if (asked) setFine(asked.name, true);
    goOn(d, false);
    if (d.answer !== 'gone')
      gone.current.push({ of, id: d.id, note: note === drafted ? undefined : note, keep: drafted?.keep });
    if (mine && mine !== drafted)
      outbox.queue({
        label: 'Letting your comment go',
        send: () => Promise.resolve(),
        back: () => {
          putBack(mine);
          if (drafted) edit(drafted.id, { keep: undefined });
          if (asked) setFine(asked.name, false);
        },
      });
  };
  /** The last one here that you let go and that still is. */
  const lastGone = () => gone.current.findLast((g) => g.of === of && find(g.id)?.answer === 'gone');
  /** Makes it a doubt again, as it was, and goes there. */
  const bringBack = () => {
    const was = lastGone();
    const d = was && find(was.id);
    if (!d || !writes) return;
    if (stale) return oldCode();
    gone.current = gone.current.filter((g) => g !== was);
    if (d.draft) edit(d.draft.id, { keep: was.keep });
    if (d.asked) setFine(d.asked.name, false);
    if (was.note) putBack(was.note);
    goPlace(d.id);
    say('Here is what you let go last. You can answer it again.');
  };
  /** Does this where you are. Anywhere else it only goes to the first open doubt, so nothing is answered unseen. */
  const here = (answer: (id: string) => void) => () => {
    if (at) return answer(at.id);
    if (left.length) return next();
    if (writes && all.length) say('Every question is answered');
  };
  return {
    at,
    left,
    next,
    tell,
    letGo,
    own,
    /** Undo, when nothing waits to go out. Null when there is nothing to bring back. */
    undo: () => (writes && lastGone() ? bringBack : null),
    decide: (yes: boolean, id: string) => (yes ? tell : letGo)(id),
    keep: here(tell),
    drop: here(letGo),
    /** Tells the author too, with the cursor in the words. */
    edit: (id = stop) => {
      const d = find(id);
      const mine = draft?.notes.find((n) => n.id === id);
      if (!d) return mine ? editNote(mine.id) : next();
      if (!writes) return;
      if (stale) return oldCode();
      const note = take(d);
      if (note) editNote(note, d.id);
      else own(id);
    },
    /** Whether an answer can be given now. */
    can: writes && !stale,
  };
}
