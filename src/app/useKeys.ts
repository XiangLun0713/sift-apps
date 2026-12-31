import { useEffect, useLayoutEffect, useRef } from 'react';
import { type KeyId, pressed } from '../keys';
import { TYPES } from '../panels/follow';
import { foldSide } from '../panels/go';
import { canSay } from '../send/words';
import { isPage } from '../shell/slots';
import type { Verdict } from '../talk';
import { keysOf, undoOf } from './actions';
import type { Features } from './useFeatures';
import { ONLY_THIS } from './useMoves';
import type { Sift } from './useSift';

const on = (e: KeyboardEvent, what: string) => e.target instanceof HTMLElement && e.target.matches(what);

/** Keys that may repeat while they are held, because they only move or resize. The rest could decide about the next PR. */
const REPEATS: KeyId[] = [
  'previousPr',
  'nextPr',
  'previousPlace',
  'nextPlace',
  'previousLine',
  'nextLine',
  'scroll',
  'nextMatch',
  'previousMatch',
  'smaller',
  'larger',
];

/** What the focus mode of the beta puts away, with its key: the lists, the settings, and how Sift looks. */
const NOT_IN_FOCUS: KeyId[] = [
  'queue',
  'mine',
  'list',
  'everything',
  'settings',
  'sync',
  'layouts',
  'foldLeft',
  'foldRight',
  'foldBottom',
  'pet',
  'help',
];

/** The keys of the sheet that sends a review. They pick, and never send. */
const SAYS: Partial<Record<KeyId, Verdict>> = {
  sayComment: 'COMMENT',
  sayChanges: 'REQUEST_CHANGES',
  sayApprove: 'APPROVE',
};

/** Decides who gets a key: a text box, the sheet that is open, focus mode, or the PR. */
function press(e: KeyboardEvent, s: Sift, features: Features) {
  const id = pressed(e);
  const held = e.repeat && !(id && REPEATS.includes(id));
  const { panel, setPanel } = s.sheet;
  const { outbox } = s.notices;
  const { reply, setReply } = s.threads;
  const { saying, sendSay, closeSay } = s.remarks;
  const { pr, focus, running } = s.rows;
  const { log, commit, find, findStep } = s.pane;
  if (s.calm.focused && id && NOT_IN_FOCUS.includes(id) && (e.metaKey || !(panel || on(e, TYPES)))) {
    e.preventDefault();
    return held ? undefined : s.notices.say(ONLY_THIS());
  }
  if (e.metaKey && id) {
    // The whole stack has answers of its own, about one of its PRs.
    const undoes = undoOf(s) ?? features.keys().undo;
    const everywhere: Partial<Record<KeyId, () => void>> = {
      search: () => setPanel('search'),
      settings: s.moves.openSettings,
      everything: () => s.calm.showAll(!s.calm.all),
      sync: s.queue.sync,
      ...(panel ? {} : { queue: () => s.moves.show('queue'), mine: () => s.moves.show('mine') }),
      ...(panel || focus === 'asking' || on(e, TYPES)
        ? {}
        : {
            foldLeft: () => foldSide(s, features, 'left'),
            foldRight: () => foldSide(s, features, 'right'),
            foldBottom: () => foldSide(s, features, 'bottom'),
          }),
      // In a text box, ⌘Z belongs to the text.
      ...(!e.shiftKey && undoes && !on(e, 'input,textarea') ? { undo: () => undoes(e) } : {}),
      find: s.pane.openFind,
      nextMatch: () => findStep.current(1),
      previousMatch: () => findStep.current(-1),
      confirm: () => {
        if (panel === 'own') s.own.confirmOwn();
        else if (reply) s.threads.sendReply();
        else if (saying && on(e, '#remarks *')) sendSay();
        else if (panel === 'approve') s.hold.confirm();
        // The whole stack sends the review of one of its PRs.
        else if (features.keys().confirm) features.keys().confirm!(e);
        // A feature's sheet has its own ⌘⏎. The review behind it must not go out instead.
        else if (!panel?.startsWith('feature:')) s.hold.post();
      },
      larger: () => s.look.resize(0.5),
      smaller: () => s.look.resize(-0.5),
      resetText: () => s.look.resize(0),
    };
    const run = everywhere[id];
    if (run) {
      e.preventDefault();
      if (!held) run();
      return;
    }
  }
  // The browser would press the button again for as long as ⏎ is held.
  if (held && id === 'go' && on(e, 'button,summary')) return e.preventDefault();
  if (id === 'close') {
    // Whatever had the cursor closed itself with it, and may be gone by now.
    if (e.defaultPrevented) return;
    if (e.target instanceof HTMLTextAreaElement) {
      e.target.blur();
      if (reply && !reply.text.trim()) setReply(null);
      if (pr && saying && !saying.text.trim()) closeSay(pr.key);
      return;
    }
    // Search handles Esc itself, because it may only go back a level.
    if (panel === 'search') return;
    if (panel) return setPanel(null);
    // What was open beside the PR is still there, behind the page.
    if (isPage(s.rows.selected)) return s.moves.leavePage();
    if (find) return s.pane.setFind(null);
    if (s.map.name) return s.map.stop();
    if (log) return s.pane.closeLog();
    if (commit) return s.pane.closeCommit();
    if (focus) return s.moves.leaveFocus();
    // What you are writing stays in front of you. ⌘K still goes Home.
    return s.review.draft || reply || saying ? undefined : s.moves.goHome();
  }
  if (panel === 'snooze') {
    const until = pressed(e, 'snooze');
    if (!until) return;
    e.preventDefault();
    return until === 'forGood' ? s.snooze.remove() : s.snooze.snooze(until === 'untilPush');
  }
  if (panel === 'send') {
    const { draft, setVerdict } = s.review;
    const say = pressed(e, 'send');
    const v = say && SAYS[say];
    if (!v || !draft || !canSay(draft, v)) return;
    e.preventDefault();
    return held ? undefined : setVerdict(v);
  }
  if (panel || !id || e.metaKey || e.ctrlKey || e.altKey) return;
  if (on(e, TYPES)) return;
  if (focus === 'asking') return;
  if (running && !running.set[running.at]) {
    if (id === 'go') s.moves.leaveFocus();
    if (id === 'undo') outbox.undo();
    if (id === 'previousPr') s.moves.step(-1);
    return;
  }
  // On a button or a switch reached with Tab, these two press it.
  if ((id === 'go' || id === 'scroll') && on(e, 'button,summary,input')) return;
  const run = { ...keysOf(s), ...features.keys() }[id];
  if (run) {
    e.preventDefault();
    if (!held) run(e);
  }
}

const keepEsc = (e: KeyboardEvent) => {
  if (e.key === 'Escape') e.preventDefault();
};
/** While a word is composed, in Chinese for example. WebKit ends the word first, and marks the key after it with 229. */
const composes = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

/**
 * Keeps esc in the main window, on every page of it. macOS leaves full screen when nobody uses the key. A press reaches
 * the parts of the window once, however long it is held.
 */
export function useEsc() {
  useEffect(() => {
    const first = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (composes(e)) return e.stopImmediatePropagation();
      if (e.repeat) {
        e.preventDefault();
        return e.stopImmediatePropagation();
      }
      // Added now to come last: a key that is kept earlier looks as if something has already closed.
      addEventListener('keydown', keepEsc, { once: true });
    };
    addEventListener('keydown', first, true);
    return () => removeEventListener('keydown', first, true);
  }, []);
}

/** One listener for the whole window, always with the newest state. */
export function useKeys(sift: Sift, features: Features) {
  const latest = useRef({ sift, features });
  latest.current = { sift, features };
  // Before the window shows. An effect of the usual kind comes after that, and a key in between would reach nobody.
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => press(e, latest.current.sift, latest.current.features);
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
}
