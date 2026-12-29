import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { PanelState } from '../app/usePanel';
import type { Review } from '../app/useReview';
import type { Rows } from '../app/useRows';
import { num } from '../bits';
import type { CriticalState } from '../critical/useCritical';
import { keyLabel } from '../keys';
import { fileKey } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { Answers } from '../questions/useAnswers';
import { index } from '../spaces/kept';
import { undecided } from '../talk';
import { holdFor, isSecond } from './hold';

export type Hold = ReturnType<typeof useHold>;
/**
 * Approving, alone or with your draft: a tap for a low risk, a longer hold for a higher one. Letting go early sends
 * nothing. Another verdict needs no hold.
 */
export function useHold(
  { pr }: Rows,
  { hidesCode, turn, who }: LayoutState,
  { writes, draft, canPost, approve, postDraft }: Review,
  { left, next }: Answers,
  /** Shows a guarded line that this PR changes, once, in place of approving. True when it did. */
  stopped: () => boolean,
  /** What the trial with the critical code says you have not opened. Nothing while it is off. */
  { unopened: closed, missing, waits, openAll }: Pick<CriticalState, 'unopened' | 'missing' | 'waits' | 'openAll'>,
  { panel, setPanel }: PanelState,
  { say }: Notices,
) {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The key that is down. Empty for the mouse. */
  const by = useRef('');
  /** What went out last, and when. */
  const sent = useRef({ pr: '', at: 0 });
  const send = () => {
    if (ready && pr) sent.current = { pr: pr.key, at: Date.now() };
    (draft ? postDraft : approve)();
  };
  /** The rest of a double press: it was meant for the PR before, which has just made room for this one. */
  const second = () => ready && !!pr && isSecond(sent.current, pr.key, Date.now());
  const ready = draft ? canPost : writes;
  const approves = !draft || draft.verdict === 'APPROVE';
  const unopened = pr && approves ? closed : 0;
  const ms = pr && approves ? holdFor(pr.risk, unopened > 0 || waits) : 0;
  /** With questions open, it goes to the next one in place of approving. True when it did. */
  const unanswered = () => {
    if (!left.length) return false;
    setPanel(null);
    next();
    const open = left.length === 1 ? '1 question left' : `${left.length} questions left`;
    say(`${open}. To approve without ${left.length === 1 ? 'it' : 'them'}, use ${keyLabel('search')}.`);
    return true;
  };
  /** Shows the code first when it is out of sight. The next press approves. */
  const unseen = () => {
    if (!hidesCode || !approves || !ready) return false;
    setPanel(null);
    turn('code');
    say('Here is the code. Read it, then approve.');
    return true;
  };
  /** With drafted comments you did not check, it first shows what goes out and what stays behind. The next press sends. */
  const unchecked = () => {
    if (!ready || panel === 'preview' || !undecided(draft).length) return false;
    setPanel('preview');
    return true;
  };
  const latest = useRef(send);
  latest.current = send;
  const stop = useCallback(() => {
    // Every key and every press comes by here, and without a hold there is nothing to draw.
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    setOn(false);
  }, []);
  /** A press that ends early opens the code that is not open yet, or says why it takes a hold. */
  const explain = () => {
    const opened = unopened ? openAll() : null;
    if (opened) return say(opened);
    const hold = `Hold ${draft ? 'the button' : keyLabel('approve')} to approve`;
    if (waits && approves) return say(`${hold} without the code. It is still on its way.`);
    if (unopened)
      return say(`${hold}. GitHub left out ${num(missing)} ${missing === 1 ? 'line' : 'lines'}, so look there first.`);
    say(`${hold}. ${pr?.risk ? `The risk is ${pr.risk}.` : 'The risk is not known yet.'}`);
  };
  const hint = useRef(explain);
  hint.current = explain;
  const start = (what: string) => {
    // A hold is long enough to be meant.
    if (timer.current || (!ms && second()) || unchecked() || unseen()) return;
    if (ready && approves && (unanswered() || stopped())) return;
    // Sending also says why something cannot be sent.
    if (!ready || !ms) return send();
    by.current = what;
    setOn(true);
    timer.current = setTimeout(() => {
      stop();
      latest.current();
    }, ms);
  };
  // Another PR, new code, another rating, another layout or workspace, or a sheet on top: what was held is no longer what you see.
  const what = `${pr ? fileKey(pr.raw) : ''} ${ms} ${panel} ${ready} ${!draft} ${unopened} ${hidesCode} ${who} ${!left.length} ${index().at}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it stops because this changed
  useEffect(() => stop, [what, stop]);
  useEffect(() => {
    const early = () => {
      if (timer.current) hint.current();
      stop();
    };
    // Once ⌘ is pressed a Mac no longer tells that A came up, so any other key ends the hold too.
    const other = (e: KeyboardEvent) => {
      if (e.code !== by.current) stop();
    };
    addEventListener('keyup', early);
    addEventListener('pointerup', early);
    addEventListener('keydown', other);
    addEventListener('pointercancel', stop);
    addEventListener('blur', stop);
    return () => {
      removeEventListener('keyup', early);
      removeEventListener('pointerup', early);
      removeEventListener('keydown', other);
      removeEventListener('pointercancel', stop);
      removeEventListener('blur', stop);
    };
  }, [stop]);
  // The question is about the PR and the code it was asked for, and nothing else.
  const about = `${pr ? fileKey(pr.raw) : ''} ${ms} ${ready} ${hidesCode}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it closes because this changed
  useEffect(() => () => setPanel((p) => (p === 'approve' ? null : p)), [about, setPanel]);
  const ask = () => {
    if (second() || unchecked() || unseen()) return;
    if (ready && approves && stopped()) return;
    if (ready && approves && (ms || left.length)) setPanel('approve');
    else send();
  };
  return {
    on,
    ms,
    /** Changed lines you have not opened, for the button and the question. */
    unopened,
    openCode: () => {
      setPanel(null);
      explain();
    },
    /** The button, held or clicked. `what` is the key that holds it, if one does. */
    start,
    /** A is only for a PR without a draft. */
    approve: (what: string) => {
      if (!draft) start(what);
    },
    /** ⌘⏎ is only for a draft. It asks, because a Mac does not tell when ⏎ comes up while ⌘ is down. */
    post: () => {
      if (draft) ask();
    },
    /** For a press that cannot be held, such as an action in ⌘K: it asks once more instead. */
    ask,
    confirm: () => {
      if (unseen()) return;
      setPanel(null);
      send();
    },
  };
}
