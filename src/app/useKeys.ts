import { useEffect, useRef } from 'react';
import { type KeyId, pressed } from '../keys';
import { isPage } from '../shell/slots';
import { keysOf } from './actions';
import type { Features } from './useFeatures';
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
  if (e.metaKey && id) {
    const everywhere: Partial<Record<KeyId, () => void>> = {
      search: () => setPanel('search'),
      settings: () => setPanel('settings'),
      sync: s.queue.sync,
      ...(panel ? {} : { queue: () => s.moves.show('queue'), mine: () => s.moves.show('mine') }),
      // In a text box, ⌘Z belongs to the text.
      ...(!e.shiftKey && outbox.label && !on(e, 'input,textarea') ? { undo: outbox.undo } : {}),
      find: s.pane.openFind,
      nextMatch: () => findStep.current(1),
      previousMatch: () => findStep.current(-1),
      confirm: () => {
        if (panel === 'own') s.own.confirmOwn();
        else if (reply) s.threads.sendReply();
        else if (saying && on(e, '#remarks *')) sendSay();
        else if (panel === 'approve') s.hold.confirm();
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
    if (find) return s.pane.setFind(null);
    if (isPage(s.rows.selected)) return s.moves.leavePage();
    if (log) return s.pane.closeLog();
    return commit ? s.pane.closeCommit() : s.moves.leaveFocus();
  }
  if (panel === 'snooze') {
    const until = pressed(e, 'snooze');
    if (!until) return;
    e.preventDefault();
    return s.snooze.snooze(until === 'untilPush');
  }
  if (panel || !id || e.metaKey || e.ctrlKey || e.altKey) return;
  if (on(e, 'input:not([type=checkbox]),textarea,select')) return;
  if (focus === 'asking') return;
  if (running && !running.set[running.at]) {
    if (id === 'go') s.moves.leaveFocus();
    if (id === 'undo') outbox.undo();
    if (id === 'previousPr') s.moves.step(-1);
    return;
  }
  // On a button reached with Tab, these two press it.
  if ((id === 'go' || id === 'scroll') && on(e, 'button,summary')) return;
  const run = { ...keysOf(s), ...features.keys() }[id];
  if (run) {
    e.preventDefault();
    if (!held) run(e);
  }
}

/** One listener for the whole window, always with the newest state. */
export function useKeys(sift: Sift, features: Features) {
  const latest = useRef({ sift, features });
  latest.current = { sift, features };
  useEffect(() => {
    const down = (e: KeyboardEvent) => press(e, latest.current.sift, latest.current.features);
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
}
