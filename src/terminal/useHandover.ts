import { useEffect, useMemo, useRef } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';

/** Longer than a slow Mac takes to open the page of the terminal. */
const GIVE_UP = 5000;
/** How long you stop when a word is over. */
const PAUSE = 700;

/**
 * The keyboard moves between two pages, and that takes a moment. What you type for the terminal must not be a key of
 * Sift in between, where one letter approves a PR.
 */
export function useHandover(on: boolean, notices: Sift['notices']) {
  const state = useRef<'here' | 'goes' | 'ends'>('here');
  const timer = useRef(0);
  const say = useRef(notices.say);
  say.current = notices.say;

  const hand = useMemo(() => {
    const be = (next: typeof state.current, ms = 0, then = () => be('here')) => {
      clearTimeout(timer.current);
      state.current = next;
      if (ms) timer.current = window.setTimeout(then, ms);
    };
    const stay = () => api.stayInSift().catch(() => {});
    /** It will not come. You may still be typing for it. */
    const fail = (why: string) => {
      be('ends', PAUSE);
      say.current(why);
      void stay();
    };
    return {
      goes: () => state.current === 'goes',
      /** You asked for the terminal. */
      go: () => be('goes', GIVE_UP, () => fail('The terminal did not open. Press its key again')),
      /** It shows, so Rust can move the keyboard. */
      ask: () => void api.goToTerminal().catch((e: unknown) => fail(String(e))),
      /** The terminal went away while the keyboard was in it. */
      ends: () => be('ends', PAUSE),
      here: () => be('here'),
      /** Whether this key was not for Sift. */
      takes(e: KeyboardEvent) {
        if (state.current === 'here') return false;
        // The menu of macOS still gets its own, such as ⌘Q.
        if (!e.metaKey) e.preventDefault();
        e.stopImmediatePropagation();
        if (state.current === 'ends') be('ends', PAUSE);
        else if (e.key === 'Escape') {
          be('here');
          void stay();
        }
        return true;
      },
      click() {
        if (state.current === 'goes') void stay();
        be('here');
      },
    };
  }, []);

  useEffect(() => {
    if (!on) return;
    // The keyboard has left this page, so it is there.
    const left = (e: FocusEvent) => e.target === window && hand.here();
    addEventListener('blur', left);
    addEventListener('pointerdown', hand.click, true);
    return () => {
      hand.here();
      removeEventListener('blur', left);
      removeEventListener('pointerdown', hand.click, true);
    };
  }, [on, hand]);
  return hand;
}
