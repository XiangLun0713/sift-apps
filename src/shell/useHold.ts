import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { PanelState } from '../app/usePanel';
import type { Reading } from '../app/useReading';
import type { Review } from '../app/useReview';
import type { Rows } from '../app/useRows';
import { num } from '../bits';
import type { CriticalState } from '../critical/useCritical';
import { keyLabel, lettersOn } from '../keys';
import { fileKey } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { Answers } from '../questions/useAnswers';
import { picked } from '../send/words';
import { index } from '../spaces/kept';
import { holdFor, isSame, isSecond, looksFirst } from './hold';

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** The same words on the button's question and in what Sift says. */
export const unseenLines = (n: number) => `You have not seen ${num(n)} ${n === 1 ? 'line' : 'lines'}`;
export const questionsLeft = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'} left`;

export type Hold = ReturnType<typeof useHold>;
type Skips = { unread: number; total: number };
const NONE: Skips = { unread: 0, total: 0 };
/**
 * Approving in one press: a tap for a low risk, a longer hold for a higher one. With lines that you have not seen, the
 * press goes to the next of them, and holding on approves without them. Letting go early sends nothing. A draft goes out
 * by its own sheet, where approving a high risk takes the same hold.
 */
export function useHold(
  { pr }: Rows,
  { hidesCode, turn, who }: LayoutState,
  { writes, draft, canPost, canSend, approve, postDraft, setVerdict }: Review,
  { left, next }: Answers,
  reading: Reading,
  /** Shows a guarded line that this PR changes, once, in place of approving. True when it did. */
  stopped: () => boolean,
  /** What the trial with the critical code says you have not opened. Nothing while it is off. */
  { unopened: closed, missing, waits, openAll }: Pick<CriticalState, 'unopened' | 'missing' | 'waits' | 'openAll'>,
  { panel, setPanel }: PanelState,
  { say, suggest, takeBack }: Notices,
) {
  /** The hold that runs. What it takes stays as it was when you pressed, although lines come into view meanwhile. */
  const [held, setHeld] = useState<{ ms: number; unread: number } | null>(null);
  /** The version of a PR whose unseen lines you were shown. */
  const looked = useRef('');
  /** When the sheet of a draft came up, with which verdict. */
  const opened = useRef<{ at: number; verdict: ReturnType<typeof picked> }>({ at: 0, verdict: null });
  /** When ⌘⏎ in that sheet asked once more. */
  const askedAgain = useRef(0);
  /** What was left when you pressed. */
  const pressed = useRef<ReturnType<Reading['readNow']>>(null);
  /** The words beside the offer to approve anyway, and what it does. */
  const offered = useRef('');
  const asks = useRef<(always: boolean) => void>(undefined);
  /** Asks for an approval that failed, as any press does. False when something else is in front of you by now. */
  const tryAgain = useRef<(of: string) => boolean>(undefined);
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
    const of = pr ? fileKey(pr.raw) : '';
    if (ready && pr) sent.current = { pr: pr.key, at: Date.now() };
    if (draft) postDraft();
    else approve(() => tryAgain.current?.(of) ?? false);
  };
  /** The rest of a double press: it was meant for the PR before, which has just made room for this one. */
  const second = () => ready && !!pr && isSecond(sent.current, pr.key, Date.now());
  const ready = draft ? canPost : writes;
  const approves = !draft || draft.verdict === 'APPROVE';
  const unopened = pr && approves ? closed : 0;
  /** The files are still on their way, so nobody can say what you have not seen. */
  const noCode = waits || (!!pr && !pr.files);
  const msFor = ({ unread, total }: Skips) =>
    pr && approves ? holdFor(pr.risk, unopened > 0 || noCode, total ? unread / total : 0) : 0;
  const ms = msFor(NONE);
  /** Whether the answer in the sheet of a draft is held too. */
  const heavy = !!draft && ready && ms >= holdFor('high');
  /** Asked only when you press, so that the whole window is not drawn again while you scroll. */
  const now = () => (approves && ready ? reading.readNow() : null);
  const version = pr ? `${fileKey(pr.raw)} ${noCode}` : '';
  /** With questions open, it goes to the next one in place of approving. True when it did. */
  const unanswered = () => {
    if (!left.length) return false;
    setPanel(null);
    next();
    const them = left.length === 1 ? 'it' : 'them';
    offered.current = `${questionsLeft(left.length)}. To approve without ${them}, use ${keyLabel('search')}.`;
    // It asks, and never approves by itself.
    suggest(offered.current, { name: 'Approve anyway', run: () => asks.current?.(true) });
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
    // An approval can go out without a word, so an empty draft may be ready too.
    if (canSend || canPost) setPanel('send');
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
    setHeld(null);
  }, []);
  /** Goes to the next line that you have not seen, or to the file that GitHub left out. */
  const show = () => {
    const file = pressed.current?.unshown[0];
    if (!reading.nextUnread(true) && file) reading.jump(file, 0);
  };
  /** A press that ends early opens the code that is not open yet, or says what is left and that it takes a hold. */
  const explain = () => {
    looked.current = version;
    const opened = unopened ? openAll() : null;
    if (opened) return say(opened);
    const hold = `Hold ${lettersOn() ? keyLabel('approve') : 'the button'} to approve`;
    const back = `${keyLabel('confirm')} goes back to your review`;
    if (noCode && approves) return say(`${draft ? back : `${hold} without the code`}. It is still on its way.`);
    const { unread = 0, left: here, unshown = [] } = pressed.current ?? {};
    if (unread && !unopened) {
      if (here?.size)
        return say(`${unseenLines(unread)}, and here is the next. ${draft ? back : `${hold} without reading on`}.`);
      const name = unshown[0]!.split('/').pop();
      return say(
        `GitHub did not show all of ${name}. Tick it once you have read it there, or ${draft ? back : lower(hold)}.`,
      );
    }
    if (unopened)
      return say(
        `${draft ? back : hold}. GitHub left out ${num(missing)} ${missing === 1 ? 'line' : 'lines'}, so look there first.`,
      );
    say(`${draft ? back : hold}. ${pr?.risk ? `The risk is ${pr.risk}.` : 'The risk is not known yet.'}`);
  };
  /** The button that was only pressed asks, for whoever can't hold it. Code that you have not seen comes first. */
  const tapped = () => {
    if (looked.current !== version && (unopened || pressed.current?.unread)) {
      if (panel) {
        // It stood in front of the code.
        setPanel(null);
        if (!unopened) show();
      }
      return explain();
    }
    const opened = unopened ? openAll() : null;
    if (!opened) return ask(true);
    setPanel(null);
    say(opened);
  };
  const hint = useRef(explain);
  hint.current = explain;
  const tap = useRef(tapped);
  tap.current = tapped;
  const start = (what: string, button = false) => {
    short.current = false;
    if (timer.current) return;
    pressed.current = now();
    const skips = pressed.current ?? NONE;
    const takes = msFor(skips);
    // A hold is long enough to be meant.
    if ((!takes && second()) || looks() || unseen()) return;
    // The sheet of a draft has said which questions are open.
    if (ready && approves && !draft && unanswered()) return;
    if (ready && approves && stopped()) {
      // That Sift has no code yet is said once, whoever says it.
      if (noCode) looked.current = version;
      return setPanel(null);
    }
    // Focus mode has not shown the end yet, and there a tap would be blind.
    if (ready && approves && !takes && reading.only && reading.toDecide())
      return say(`This is what is left. ${keyLabel('approve')} again approves.`);
    // Sending also says why something cannot be sent.
    if (!ready || !takes) return send();
    // Beside the button stands what is left, and the code shows what you would skip.
    reading.toDecide();
    const first = !!pr && looksFirst(pr.risk) && looked.current !== version && (!!skips.unread || !!unopened || noCode);
    if (first) setPanel(null);
    if (skips.unread && !unopened && (first || !panel)) show();
    if (first) return explain();
    by.current = what;
    onButton.current = button;
    setHeld({ ms: takes, unread: skips.unread });
    timer.current = setTimeout(() => {
      stop();
      latest.current();
    }, takes);
  };
  // Another PR, new code, another rating, another layout or workspace, or a sheet on top: what was held is no longer what you see.
  const what = `${pr ? fileKey(pr.raw) : ''} ${ms} ${panel} ${ready} ${!draft} ${unopened} ${noCode} ${hidesCode} ${who} ${!left.length} ${index().at}`;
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
  // An offer to approve is about the PR and the code where it was made. A draft has its own sheet.
  const here = `${pr ? fileKey(pr.raw) : ''} ${!draft}`;
  const withdraw = useCallback(() => takeBack(offered.current), [takeBack]);
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it goes because this changed
  useEffect(() => withdraw, [here, withdraw]);
  // The question is about the PR and the code it was asked for, and nothing else.
  const about = `${pr ? fileKey(pr.raw) : ''} ${ms} ${ready} ${hidesCode}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it closes because this changed
  useEffect(() => () => setPanel((p) => (p === 'approve' ? null : p)), [about, setPanel]);
  // The same for the sheet of a draft. Picking a verdict in it changes the hold, and must not close it.
  const from = `${pr ? fileKey(pr.raw) : ''} ${!draft}`;
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it closes because this changed
  useEffect(() => () => setPanel((p) => (p === 'send' ? null : p)), [from, setPanel]);
  const cameUp = useEffectEvent(() => {
    opened.current = { at: Date.now(), verdict: draft ? picked(draft) : null };
  });
  useEffect(() => {
    if (panel === 'send') cameUp();
  }, [panel]);
  /** The answer in the sheet of a draft. The sheet has said what is open, so only a high risk asks again, for whoever does not hold the button. */
  const answer = (byKey = false) => {
    if (second() || unseen()) return;
    if (!ready || !approves) return send();
    if (stopped()) return setPanel(null);
    pressed.current = now();
    const { unread } = pressed.current ?? NONE;
    if (looked.current !== version && (unopened || noCode || (unread && pr && looksFirst(pr.risk)))) {
      setPanel(null);
      if (!unopened) show();
      return explain();
    }
    // ⌘⏎ that opened the sheet, made twice, has not read it. A click has to find the button first.
    const { at, verdict } = opened.current;
    if (byKey && (ms || unread || left.length) && draft && verdict === picked(draft) && isSame(at, Date.now()))
      return say(`Read this first. ${keyLabel('confirm')} again approves.`);
    if (!heavy) return send();
    // A Mac does not tell that ⏎ came up while ⌘ is down, so these keys can't be held.
    askedAgain.current = Date.now();
    ask(true);
  };
  /** `always` is for a press that was too short to be a hold, which never sends anything by itself. */
  function ask(always = false) {
    if (second() || looks() || unseen()) return;
    if (ready && approves && stopped()) return setPanel(null);
    if (ready && approves && (always || ms || left.length || now()?.unread)) setPanel('approve');
    else send();
  }
  /** For a menu, where the line beside the one you want is easily hit. It opens the sheet, also where a press would send. */
  const onlyAsk = () => {
    if (second()) return;
    if (canSend) return setPanel('send');
    if (!draft && ready && !unseen() && !stopped()) setPanel('approve');
  };
  asks.current = ask;
  tryAgain.current = (of) => {
    if (!pr || of !== fileKey(pr.raw) || !writes || draft) return false;
    ask();
    return true;
  };
  return {
    on: !!held,
    ms: held?.ms ?? ms,
    /** How long it takes with these lines not seen, and with what stands on the screen now. */
    msFor,
    msNow: () => msFor(now() ?? NONE),
    /** What the hold that runs would skip. */
    skips: held?.unread,
    approves: approves && ready,
    heavy,
    /** Changed lines you have not opened, for the button and the question. */
    unopened,
    openCode: () => {
      setPanel(null);
      pressed.current = now();
      if (!unopened) show();
      explain();
    },
    /** Whether the code is still on its way. */
    waits: approves && noCode,
    /** The button, held or clicked. `what` is the key that holds it, if one does. */
    start: (what: string) => start(what, true),
    /** The click at the end of a press that was too short to be a hold. */
    clicked: () => {
      if (short.current) tapped();
      short.current = false;
    },
    /** With a draft, A only picks the verdict, and the sheet asks for the rest. */
    approve: (what: string) => {
      // The end of a double press was meant for the PR before this one.
      if (canSend && !second()) setVerdict('APPROVE');
      start(what);
    },
    /** ⌘⏎ is only for a draft. It opens the sheet, and there it is the answer. */
    post: () => {
      if (!draft) return;
      if (panel === 'send') answer(true);
      else looks();
    },
    /** The button in that sheet. */
    answer: () => answer(),
    /** For a press that cannot be held, such as an action in ⌘K: it asks once more instead. */
    ask: () => ask(),
    onlyAsk,
    confirm: () => {
      if (unseen()) return;
      if (isSame(askedAgain.current, Date.now())) return say(`Read this first. ${keyLabel('confirm')} again approves.`);
      setPanel(null);
      send();
    },
  };
}
