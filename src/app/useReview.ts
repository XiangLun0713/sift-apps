import { useMemo } from 'react';
import { api, type Mark, refOf } from '../api';
import type { Config } from '../config';
import type { Spot } from '../diff/File';
import type { Guess } from '../judgement/useGuess';
import { keyLabel } from '../keys';
import { called, fileKey, type Pr } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { QuestionState } from '../questions/useQuestions';
import { lessons } from '../review';
import { type Draft, type Note, type Side, toReview, undecided, type Verdict, written } from '../talk';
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
) {
  const draft = pr && drafts[pr.key];
  const writes = !!pr && !own && !doneNow[pr.key] && pr.raw.state === 'OPEN';
  const stale = !!draft?.commit && !!pr && draft.commit !== pr.raw.headRefOid;
  const canPost = !!draft && !stale && (draft.verdict === 'APPROVE' || written(draft).length > 0);
  const change = (f: (d: Draft) => Draft) => {
    if (pr) changeAny(pr.key, f, pr.raw.headRefOid);
  };
  const oldCode = () => say(`The author pushed. ${keyLabel('draft')} checks your draft against the new code.`);

  /** Puts a comment in your review, unless it cannot have one now. */
  const put = (note: Omit<Note, 'id'>) => {
    if (!pr || !writes) return false;
    if (stale) {
      oldCode();
      return false;
    }
    change((d) => ({ ...d, notes: [...d.notes, { ...note, id: `note${Date.now().toString(36)}` }] }));
    return true;
  };
  const add = (path: string | null, line: number, side: Side, text = '') => {
    if (!pr || !writes) return;
    if (stale) return oldCode();
    if (!path) turn('brief');
    const here = draft?.notes.find((n) => n.path === path && n.line === line && n.side === side);
    if (here) return document.querySelector<HTMLTextAreaElement>(`#${here.id} textarea`)?.focus();
    put({ path, line, side, tag: null, text });
  };
  const edit = (id: string, c: Partial<Note>) =>
    change((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...c } : n)) }));
  const remove = (id: string) => change((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
  const setVerdict = (verdict: Verdict) => change((d) => ({ ...d, verdict }));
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
        ? `All checked. ${keyLabel('confirm')} posts ${kept} ${kept === 1 ? 'comment' : 'comments'}.`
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
  const send = ({ key, raw }: Pr, d: Draft, what: string, answered: Mark[], from = '') => {
    const id = fileKey(raw);
    setProblem('');
    setDone((o) => ({ ...o, [id]: what }));
    outbox.queue({
      label: `${what === 'Approved' ? 'Approving' : 'Reviewing'} ${called(key)}${from}`,
      send: () =>
        api.review(refOf(raw), toReview(d, raw.headRefOid, config.tags)).then(() => {
          removeDraft(key);
          const marks = [...answered, ...marksOf(d)];
          if (marks.length) api.mark(refOf(raw), raw.headRefOid, marks).catch(say);
          void decided(raw, d.verdict);
          const learnt = lessons(d);
          if (learnt.length) api.learn(learnt).catch(say);
          void api.checkNow();
        }),
      back: () => {
        setDone(({ [id]: _, ...rest }) => rest);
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
  /** You said yes on the watch. What you look at here stays, because you may be reading something else. */
  const approveAway = (to: Pr, answered: Mark[]) =>
    send(to, { verdict: 'APPROVE', notes: [] }, 'Approved', answered, ' from your watch');
  const approve = () => {
    if (writes && !draft) post({ verdict: 'APPROVE', notes: [] }, 'Approved');
  };
  const postDraft = () => {
    if (stale) return oldCode();
    setPanel(null);
    if (draft && canPost) post(draft, draft.verdict === 'APPROVE' ? 'Approved' : 'Reviewed');
  };
  // The same list for the same places, so that typing in a comment does not draw the diff again.
  const spotsKey = JSON.stringify(
    (draft?.notes ?? []).filter((n) => n.path).map(({ id, path, line, side }) => ({ id, path, line, side })),
  );
  const spots = useMemo<Spot[]>(() => JSON.parse(spotsKey), [spotsKey]);
  return {
    draft,
    writes,
    stale,
    canPost,
    spots,
    put,
    add,
    edit,
    remove,
    setVerdict,
    goNote,
    decide,
    editNote,
    discard,
    approve,
    approveAway,
    postDraft,
  };
}
