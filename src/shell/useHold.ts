import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { PanelState } from '../app/usePanel';
import type { Review } from '../app/useReview';
import type { Rows } from '../app/useRows';
import { num } from '../bits';
import type { CriticalState } from '../critical/useCritical';
import { keyLabel, lettersOn } from '../keys';
import { fileKey } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { Answers } from '../questions/useAnswers';
import { index } from '../spaces/kept';
import { holdFor, isSecond } from './hold';

export type Hold = ReturnType<typeof useHold>;
/**
 * Approving, alone or with your draft: a tap for a low risk, a longer hold for a higher one. Letting go early sends
 * nothing. Another verdict needs no hold.
 */
export function useHold(
  { pr }: Rows,
  { hidesCode, turn, who }: LayoutState,
  { writes, draft, canPost, canSend, approve, postDraft, setVerdict }: Review,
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
  /** Whether the button is held, and not the letter for it. */
  const onButton = useRef(false);
  /** The mouse let go of the button too early. The click that follows asks. */
  const short = useRef(false);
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
  /** A draft goes out only by its own sheet, which shows all of it. Outside of that, a press opens the sheet. */
  const looks = () => {
    if (!draft || panel === 'send') return false;
    if (canSend) setPanel('send');
    // It says why there is nothing to send.
    else postDraft();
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
    const hold = `Hold ${draft || !lettersOn() ? 'the button' : keyLabel('approve')} to approve`;
    if (waits && approves) return say(`${hold} without the code. It is still on its way.`);
    if (unopened)
      return say(`${hold}. GitHub left out ${num(missing)} ${missing === 1 ? 'line' : 'lines'}, so look there first.`);
    say(`${hold}. ${pr?.risk ? `The risk is ${pr.risk}.` : 'The risk is not known yet.'}`);
  };
  /** The button that was only pressed asks, for whoever can't hold it. Code that is not open yet comes first. */
  const tapped = () => {
    const opened = unopened ? openAll() : null;
    if (!opened) return ask();
    setPanel(null);
    say(opened);
  };
  const hint = useRef(explain);
  hint.current = explain;
  const tap = useRef(tapped);
  tap.current = tapped;
  const start = (what: string, button = false) => {
    short.current = false;
    // A hold is long enough to be meant.
    if (timer.current || (!ms && second()) || looks() || unseen()) return;
    if (ready && approves && (unanswered() || stopped())) return setPanel(null);
    // Sending also says why something cannot be sent.
    if (!ready || !ms) return send();
    by.current = what;
    onButton.current = button;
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
    const early = (e: Event) => {
      const was = !!timer.current;
      stop();
      if (!was) return;
      if (!onButton.current) hint.current();
      else if (e.type === 'keyup') tap.current();
      else short.current = true;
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
  }, [stop, tap]);
  // The question is about the PR and the code it was asked for, and nothing else.
  const about = `${pr ? fileKey(pr.raw) : ''} ${ms} ${ready} ${hidesCode}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it closes because this changed
  useEffect(() => () => setPanel((p) => (p === 'approve' ? null : p)), [about, setPanel]);
  // The same for the sheet of a draft. Picking a verdict in it changes the hold, and must not close it.
  const from = `${pr ? fileKey(pr.raw) : ''} ${!draft}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it closes because this changed
  useEffect(() => () => setPanel((p) => (p === 'send' ? null : p)), [from, setPanel]);
  function ask() {
    if (second() || looks() || unseen()) return;
    if (ready && approves && stopped()) return setPanel(null);
    if (ready && approves && (ms || left.length)) setPanel('approve');
    else send();
  }
  return {
    on,
    ms,
    /** Changed lines you have not opened, for the button and the question. */
    unopened,
    openCode: () => {
      setPanel(null);
      explain();
    },
    /** Whether the code is still on its way. */
    waits: approves && waits,
    /** The button, held or clicked. `what` is the key that holds it, if one does. */
    start: (what: string) => start(what, true),
    /** The click at the end of a press that was too short to be a hold. */
    clicked: () => {
      if (short.current) tapped();
      short.current = false;
    },
    /** With a draft, A only picks the verdict, and the sheet asks for the rest. */
    approve: (what: string) => {
      if (canSend) setVerdict('APPROVE');
      start(what);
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
