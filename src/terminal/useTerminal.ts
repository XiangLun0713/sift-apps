import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { api, refOf } from '../api';
import type { Box } from '../api/terminal';
import type { Sift } from '../app/useSift';
import { pressed } from '../keys';
import { TYPES } from '../panels/follow';
import { placeOf } from '../panels/layouts';
import { PLACES_PAGE } from '../places/places';
import { repoOf } from '../reading-aids/guard';
import { isPage } from '../shell/slots';
import { NOT_NOW } from './open';
import { isCovered } from './over';
import { TERMINAL } from './place';
import { useHandover } from './useHandover';

export const BOX = 'terminal';
const WATCHED = ['class', 'style', 'open', 'hidden', 'data-tip'];

/** The box in the page, or null when its panel is folded away or not there. */
function boxNow(): { box: Element; at: Box } | null {
  const box = document.getElementById(BOX);
  if (!box?.checkVisibility({ visibilityProperty: true })) return null;
  const { x, y, width, height } = box.getBoundingClientRect();
  return width >= 1 && height >= 1 ? { box, at: { x, y, width, height } } : null;
}

/** As wide as a message gets, more or less. */
const MESSAGE = 560;
/** Sift's short messages stand low in the middle, where the terminal would hide while each of them is there. */
function liftMessages(at: Box | undefined) {
  const { style, dataset } = document.documentElement;
  const [from, to] = [innerWidth / 2 - MESSAGE / 2, innerWidth / 2 + MESSAGE / 2];
  const under = !!at && at.x < to && at.x + at.width > from && at.y + at.height > innerHeight - 140 && at.y > 200;
  if (!under) {
    delete dataset.terminal;
    return;
  }
  dataset.terminal = 'under';
  style.setProperty('--terminal', `${innerHeight - at.y}px`);
}

/**
 * Says where the terminal stands, whether it shows and for which PR. That is all this page can do with it: the terminal
 * is a page of its own, laid over this one.
 */
export function useTerminal(sift: Sift) {
  const { config, rows, look, layout, sheet, moves, notices } = sift;
  const on = config.terminal;
  const last = useRef('');
  const frame = useRef(0);
  /** You pressed its key, and it does not show yet. */
  const wanted = useRef(false);
  const hand = useHandover(on, notices);
  const left = useRef(-1000);
  /** You folded it away with ⌘J while the keyboard was in it. */
  const folded = useRef(false);

  const latest = useRef({ say: () => {}, go: () => {}, busy: false, isFolded: false });
  /** At the next frame, however much has changed until then. */
  const soon = useCallback(() => {
    frame.current ||= requestAnimationFrame(() => latest.current.say());
  }, []);

  const say = () => {
    frame.current = 0;
    const now = boxNow();
    const shows = !!now && !isCovered(now.box);
    liftMessages(now?.at);
    const pr = rows.pr ? refOf(rows.pr.raw) : null;
    const colours = { dark: look.theme === 'dark', code: look.code, text: look.text };
    const next = JSON.stringify([now?.at, shows, now && colours, now && pr]);
    if (next !== last.current) {
      last.current = next;
      api.standTerminal(now?.at ?? null, shows, colours, pr).catch((e: unknown) => notices.say(String(e)));
    }
    if (now) folded.current = false;
    if (shows && wanted.current) {
      wanted.current = false;
      if (hand.goes()) hand.ask();
    }
  };
  const go = () => {
    // The same press can arrive here again, once the terminal has given the keyboard back.
    if (!on || performance.now() - left.current < 250) return;
    if (isPage(rows.selected)) return notices.say('The terminal stands beside your PRs');
    if (rows.running) return notices.say(NOT_NOW());
    wanted.current = true;
    hand.go();
    if (placeOf(layout.now, TERMINAL)) layout.turn(TERMINAL);
    else layout.move(TERMINAL, 'Terminal', 'bottom');
    soon();
  };
  // Another PR can have a layout in which the terminal stands somewhere else.
  const isFolded = placeOf(layout.now, TERMINAL) === 'bottom' && layout.now.folded.includes('bottom');
  latest.current = { say, go, busy: !!sheet.panel, isFolded };

  useLayoutEffect(() => {
    if (on) soon();
  });
  useEffect(() => {
    if (!on) return;
    const seen = new MutationObserver(soon);
    seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED });
    const signs = ['resize', 'pointerover', 'focusin', 'focusout', 'transitionend', 'animationend'];
    for (const name of signs) addEventListener(name, soon, true);
    const down = (e: KeyboardEvent) => {
      if (hand.takes(e)) return;
      if (e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '`' || e.code === 'Backquote')) {
        e.preventDefault();
        if (!e.repeat && !latest.current.busy) latest.current.go();
      }
      // ⌘J took you out of it, so ⌘J puts you back. Otherwise what you type next would be keys of Sift.
      const typing = e.target instanceof Element && e.target.matches(TYPES);
      const { busy, isFolded } = latest.current;
      if (pressed(e) === 'foldBottom' && folded.current && isFolded && !busy && !typing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) latest.current.go();
      }
    };
    addEventListener('keydown', down, true);
    return () => {
      seen.disconnect();
      for (const name of signs) removeEventListener(name, soon, true);
      removeEventListener('keydown', down, true);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      last.current = '';
      liftMessages(undefined);
    };
  }, [on, soon, hand]);

  const heard = (what: string) => {
    if (what === 'there') return hand.here();
    if (what === 'gone') return folded.current ? hand.here() : hand.ends();
    if (what === 'fold') {
      // It does what it does in Sift, so what that is stands in one place.
      dispatchEvent(new KeyboardEvent('keydown', { key: 'j', metaKey: true, cancelable: true }));
      folded.current = true;
      // Without the wait below: a quick second press has to put you back.
      return soon();
    }
    left.current = performance.now();
    if (what === 'search') sheet.setPanel('search');
    if (what === 'settings') moves.openPage(PLACES_PAGE, rows.pr ? repoOf(rows.pr) : undefined);
  };
  const hears = useRef(heard);
  hears.current = heard;
  useEffect(() => {
    if (!on) return;
    const off = listen<string>('terminal', (e) => hears.current(e.payload));
    return () => void off.then((f) => f());
  }, [on]);

  return {
    on,
    go,
    turn: (next: boolean) => {
      if (next && !placeOf(layout.mine, TERMINAL)) layout.move(TERMINAL, 'Terminal', 'bottom');
      void sift.onConfig({ ...config, terminal: next }).catch((e: unknown) => notices.say(String(e)));
    },
  };
}
