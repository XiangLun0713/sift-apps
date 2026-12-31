import { useMemo } from 'react';
import { api, type Mark, refOf } from '../api';
import type { Config } from '../config';
import type { Spot } from '../diff/File';
import type { Ending } from '../ending/useEnding';
import type { Guess } from '../judgement/useGuess';
import { keyLabel } from '../keys';
import { called, fileKey, type Pr } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { QuestionState } from '../questions/useQuestions';
import { lessons } from '../review';
import { going, picked } from '../send/words';
import { codeOn, spanOf } from '../several/span';
import { reviewSent } from '../start/kept';
import { type Draft, type More, type Note, type Side, toReview, type Verdict, written } from '../talk';
import { marksOf } from '../work';
import type { Drafts } from './useDrafts';
import type { Moves } from './useMoves';
import type { Notices } from './useNotices';
import type { Own } from './useOwn';
import type { Pane } from './usePane';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Reading } from './useReading';
import type { Rows } from './useRows';
import { onceDrawn } from './useScroll';

export type Review = ReturnType<typeof useReview>;
/** Your review of the PR you are on: its comments, the verdict, and posting it. */
export function useReview(
  config: Config,
  { mine, doneNow, setDone }: Pick<QueueState, 'mine' | 'doneNow' | 'setDone'>,
  { pr, setView, setFocus }: Pick<Rows, 'pr' | 'setView' | 'setFocus'>,
  { turn }: Pick<LayoutState, 'turn'>,
  { drafts, change: changeAny, remove: removeDraft, restore }: Drafts,
  { setStop }: Pick<Pane, 'setStop'>,
  { marks: answers }: Pick<QuestionState, 'marks'>,
  { reveal, unfold }: Pick<Reading, 'reveal' | 'unfold'>,
  { own }: Pick<Own, 'own'>,
  { select, advance }: Pick<Moves, 'select' | 'advance'>,
  { setPanel }: Pick<PanelState, 'setPanel'>,
  { say, setProblem, outbox }: Notices,
  { decided }: Guess,
  { add: sent, takeBack }: Ending,
) {
  const draft = pr && drafts[pr.key];
  const writes = !!pr && !own && !doneNow[pr.key] && pr.raw.state === 'OPEN';
  const stale = !!draft?.commit && !!pr && draft.commit !== pr.raw.headRefOid;
  const canPost = !!draft && !stale && !!picked(draft);
  /** There is something to look at before it goes out. A comment without words is nothing yet. */
  const canSend = writes && !!draft && !stale && (!!draft.claude || written(draft).length > 0);
  const change = (f: (d: Draft) => Draft) => {
    if (pr) changeAny(pr.key, f, pr.raw.headRefOid);
  };
  const oldCode = () => say(`The author pushed. ${keyLabel('draft')} checks your draft against the new code.`);

  /** Puts a comment in your review and gives its id. Empty when it cannot have one now. */
  const put = (note: Omit<Note, 'id'>) => {
    if (!pr || !writes) return '';
    if (stale) {
      oldCode();
      return '';
    }
    const id = `note${Date.now().toString(36)}`;
    change((d) => ({ ...d, notes: [...d.notes, { ...note, id }] }));
    return id;
  };
  const add = (path: string | null, line: number, side: Side, { text = '', from = line, grow }: More = {}) => {
    if (!pr || !writes) return;
    if (stale) return oldCode();
    if (!path) turn('brief');
    const patch = pr.files?.find((f) => f.path === path)?.patch;
    const on = patch && line ? spanOf(patch, side, from, line) : { line };
    // What Claude drafted here is not yours, so your words never go into its comment.
    const mine = draft?.notes.filter((n) => !n.by && n.path === path && n.side === side) ?? [];
    const here = mine.find((n) => n.line === on.line && n.start === on.start);
    const grows = grow && !here ? mine.find((n) => from >= (n.start ?? n.line) && from <= n.line) : undefined;
    if (grows) edit(grows.id, { start: on.start, line: on.line });
    const there = here ?? grows;
    const whole = path && !line;
    // It stands above the first line, which can be far from where you are.
    if (whole) unfold(path);
    if (there)
      return whole ? editNote(there.id) : document.querySelector<HTMLTextAreaElement>(`#${there.id} textarea`)?.focus();
    const id = put({ path, ...on, side, tag: null, text });
    if (whole && id) goNote(id);
  };
  const codeOf = (n: Note) => {
    const patch =
      n.side === 'RIGHT' && !!n.line && !(n.asks && n.by) && pr?.files?.find((f) => f.path === n.path)?.patch;
    return patch ? codeOn(patch, n) : null;
  };
  const edit = (id: string, c: Partial<Note>) =>
    change((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...c } : n)) }));
  const remove = (id: string) => change((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
  const setVerdict = (verdict: Verdict) => change((d) => ({ ...d, verdict, chosen: true }));
  /** `at` is the doubt that the comment answers, which stays the place you are at. */
  const goNote = (id: string, at = id) => {
    unfold(draft?.notes.find((x) => x.id === id)?.path);
    setStop(at);
    reveal(id);
  };
  const editNote = (id: string, at = id) => {
    goNote(id, at);
    onceDrawn(() =>
      requestAnimationFrame(() => {
        const t = document.querySelector<HTMLTextAreaElement>(`#${id} textarea`);
        t?.focus({ preventScroll: true });
        t?.setSelectionRange(t.value.length, t.value.length);
      }),
    );
  };
  const discard = () => {
    if (!pr || !draft) return;
    const { key } = pr;
    setPanel(null);
    removeDraft(key);
    outbox.queue({
      label: 'Discarding the draft',
      send: () => Promise.resolve(),
      back: () => restore(key, draft),
    });
  };
  const send = ({ key, raw }: Pr, d: Draft, what: string, answered: Mark[], again?: () => void) => {
    const id = fileKey(raw);
    setProblem('');
    setDone((o) => ({ ...o, [id]: what }));
    sent(raw, d);
    outbox.queue({
      label: going(d, called(key)),
      pr: key,
      send: () =>
        api.review(refOf(raw), toReview(d, raw.headRefOid, config.tags)).then(() => {
          removeDraft(key);
          reviewSent();
          const marks = [...answered, ...marksOf(d)];
          if (marks.length) api.mark(refOf(raw), raw.headRefOid, marks).catch(say);
          void decided(raw, d.verdict);
          const learnt = lessons(d);
          if (learnt.length) api.learn(learnt).catch(say);
          void api.checkNow();
        }),
      back: () => {
        setDone(({ [id]: _, ...rest }) => rest);
        takeBack(key);
        setView(mine.some((i) => i.id === key) ? 'mine' : 'queue');
        setFocus((f) => (f && f !== 'asking' && f.set.includes(key) ? { ...f, at: f.set.indexOf(key) } : f));
        select(key);
      },
      again,
    });
  };
  const post = (d: Draft, what: string, again?: () => void) => {
    if (!pr || !writes) return;
    send(pr, d, what, answers, again);
    advance(pr.key);
  };
  /**
   * `again` asks once more after it failed. It says false when you are somewhere else by then. `notes` are the words that
   * go along, which stood beside the button.
   */
  const approve = (again: () => boolean, notes: Note[] = []) => {
    if (!pr || !writes || draft) return;
    post({ verdict: 'APPROVE', notes }, 'Approved', () => {
      if (again()) return;
      select(pr.key);
      say('Look at it once more, and then approve.');
    });
  };
  const postDraft = () => {
    if (stale) return oldCode();
    if (!canPost) return say(canSend ? 'First choose a verdict.' : 'Nothing to post yet. Write your comment first.');
    setPanel(null);
    if (draft)
      post(
        draft,
        draft.verdict === 'APPROVE' ? 'Approved' : draft.verdict === 'COMMENT' ? 'Commented' : 'Changes requested',
      );
  };
  // Only what is in your review has a card in the code. What Claude drafted besides is a doubt, which marks its own line.
  // The same list for the same places, so that typing in a comment does not draw the diff again.
  const spotsKey = JSON.stringify(
    (draft?.notes ?? [])
      .filter((n) => n.path && (!n.by || n.keep))
      .map(({ id, path, start, line, side }) => ({ id, path, start, line, side })),
  );
  const spots = useMemo<Spot[]>(() => JSON.parse(spotsKey), [spotsKey]);
  return {
    draft,
    writes,
    stale,
    canPost,
    canSend,
    spots,
    put,
    /** In the place of what answered the same since. */
    putBack: (note: Note) =>
      change((d) => ({ ...d, notes: [...d.notes.filter((n) => !note.asks || n.asks !== note.asks), note] })),
    oldCode,
    add,
    codeOf,
    edit,
    remove,
    setVerdict,
    goNote,
    editNote,
    discard,
    approve,
    postDraft,
  };
}
