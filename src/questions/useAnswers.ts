import type { Notices } from '../app/useNotices';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Review } from '../app/useReview';
import { keyLabel } from '../keys';
import { plain } from '../review';
import { marked, type Note, undecided, written } from '../talk';
import { nameOf } from './stops';
import type { Asked, QuestionState } from './useQuestions';

/** The comment that asks the author. One without words is yours to write. */
function noteFor(q: Asked): Omit<Note, 'id'> {
  const text = plain(q.comment);
  const note = { path: q.path, line: q.line, side: 'RIGHT', tag: null, text, asks: nameOf(q) } as const;
  const drafted = { ...note, id: '', tag: 'Q', by: 'claude', keep: true } as const;
  // Nobody drafted the words of a rule, so they are yours from the start.
  if (q.odd) return { ...note, tag: 'Q', was: marked({ ...note, id: '', tag: 'Q' }) };
  return text ? { ...drafted, was: marked(drafted) } : note;
}

export type Answers = ReturnType<typeof useAnswers>;
/** Going through the questions. "It's fine" and "ask the author" are the only answers, and neither one approves. */
export function useAnswers(
  { all, setFine }: QuestionState,
  { stop }: Pane,
  { goPlace, onward }: Reading,
  { draft, writes, stale, put, remove, decide, editNote }: Review,
  { say }: Notices,
) {
  const at = all.find((q) => q.id === stop || q.note?.id === stop);
  const left = writes ? all.filter((q) => !q.answer) : [];
  /** The first open question after this one, or else from the top. */
  const nextAfter = (id: string | undefined) => {
    const from = all.findIndex((q) => q.id === id);
    const open = left.filter((q) => q.id !== id);
    return open.find((q) => all.indexOf(q) > from) ?? open[0];
  };
  const next = () => {
    const q = nextAfter(at?.id) ?? left[0];
    if (q) goPlace(q.id);
  };
  const fine = (id: string) => {
    const q = all.find((x) => x.id === id);
    if (!q || !writes) return;
    const { note } = q;
    if (note?.text.trim() && marked(note) !== note.was)
      return say(`You changed this comment. ${keyLabel('drop')} removes it.`);
    if (note) remove(note.id);
    setFine(q.name, true);
    const to = nextAfter(id);
    if (to) return goPlace(to.id);
    onward(
      id,
      all.map((x) => x.id),
    );
    const comments = written(draft).filter((n) => n.id !== note?.id).length;
    say(
      comments
        ? `Every question is answered. ${keyLabel('confirm')} shows ${comments === 1 ? 'the comment' : `the ${comments} comments`} before you send.`
        : 'Every question is answered. Approving is still up to you.',
    );
  };
  /** Puts the comment on the line, where you can read and change it. It goes to GitHub only when you post your review. */
  const ask = (id = stop) => {
    const q = all.find((x) => x.id === id || x.note?.id === id);
    if (!q || !writes) return false;
    if (q.note) {
      editNote(q.note.id);
      return true;
    }
    const note = noteFor(q);
    if (!put(note)) return true;
    setFine(q.name, false);
    goPlace(q.id);
    if (note.text) say(`On the line. ${keyLabel('edit')} changes the words, ${keyLabel('nextPlace')} goes on.`);
    return true;
  };
  return {
    at,
    left,
    next,
    fine,
    ask,
    /** Y: this question is fine, or this drafted comment stays. Elsewhere it goes to the first thing to decide. */
    keep: () => {
      if (at?.id === stop) return fine(at.id);
      if (undecided(draft).length || !left.length) return decide(true);
      next();
    },
    drop: () => {
      if (!at?.note) return decide(false);
      remove(at.note.id);
      if (stop !== at.id) goPlace(at.id);
    },
    /** Whether an answer can be given now. */
    can: writes && !stale,
  };
}
