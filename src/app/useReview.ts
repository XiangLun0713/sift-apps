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
import { type Draft, type More, type Note, type Side, toReview, undecided, type Verdict, written } from '../talk';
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
  { mine, doneNow, setDone }: QueueState,
  { pr, setView, setFocus }: Rows,
  { turn }: LayoutState,
  { drafts, change: changeAny, remove: removeDraft, restore }: Drafts,
  { stop, setStop }: Pane,
  { marks: answers }: QuestionState,
  { reveal, unfold }: Reading,
  { own }: Own,
  { select, advance }: Moves,
  { setPanel }: PanelState,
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
    const mine = draft?.notes.filter((n) => n.path === path && n.side === side) ?? [];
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
    const patch = n.side === 'RIGHT' && !!n.line && !n.asks && pr?.files?.find((f) => f.path === n.path)?.patch;
    return patch ? codeOn(patch, n) : null;
  };
  const edit = (id: string, c: Partial<Note>) =>
    change((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...c } : n)) }));
  const remove = (id: string) => change((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
  const setVerdict = (verdict: Verdict) => change((d) => ({ ...d, verdict, chosen: true }));
  const goNote = (id: string) => {
    unfold(draft?.notes.find((x) => x.id === id)?.path);
    setStop(id);
    reveal(id);
  };
  /** Keeps or drops a comment Claude drafted, and goes on to the next one. */
  const decide = (keep: boolean, id = stop) => {
    if (!pr || !draft || !writes) return;
    const at = draft.notes.findIndex((n) => n.by && n.id === id);
    const open = undecided(draft).filter((n) => n.id !== id);
    if (at >= 0) edit(id, { keep });
    const next = open.find((n) => draft.notes.indexOf(n) > at) ?? open[0];
    if (next) return goNote(next.id);
    if (at < 0) return say('No drafted comments left to check');
    const kept = written({ ...draft, notes: draft.notes.map((n) => (n.id === id ? { ...n, keep } : n)) }).length;
    say(
      kept
        ? `All checked. ${keyLabel('confirm')} shows ${kept === 1 ? 'the comment' : `the ${kept} comments`} before you send.`
        : 'All checked, nothing kept',
    );
  };
  const editNote = (id = stop) => {
    const n = draft?.notes.find((x) => x.id === id) ?? undecided(draft)[0];
    if (!n) return;
    goNote(n.id);
    onceDrawn(() =>
      requestAnimationFrame(() => {
        const t = document.querySelector<HTMLTextAreaElement>(`#${n.id} textarea`);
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
  const send = ({ key, raw }: Pr, d: Draft, what: string, answered: Mark[]) => {
    const id = fileKey(raw);
    setProblem('');
    setDone((o) => ({ ...o, [id]: what }));
    sent(raw, d);
    outbox.queue({
      label: going(d, called(key)),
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
    });
  };
  const post = (d: Draft, what: string) => {
    if (!pr || !writes) return;
    send(pr, d, what, answers);
    advance(pr.key);
  };
  const approve = () => {
    if (writes && !draft) post({ verdict: 'APPROVE', notes: [] }, 'Approved');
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
  // The same list for the same places, so that typing in a comment does not draw the diff again.
  const spotsKey = JSON.stringify(
    (draft?.notes ?? [])
      .filter((n) => n.path)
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
    add,
    codeOf,
    edit,
    remove,
    setVerdict,
    goNote,
    decide,
    editNote,
    discard,
    approve,
    postDraft,
  };
}
