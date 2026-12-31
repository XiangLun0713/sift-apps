import { listen } from '@tauri-apps/api/event';
import { useEffect, useEffectEvent, useRef } from 'react';
import { api } from '../api';
import { commandsOf } from '../app/actions';
import type { Sift } from '../app/useSift';
import type { Seen } from '../feature';
import { pressed } from '../keys';
import { barOf, helpOf, type Menu } from './bar';
import { asKey, chordOf, type Entries, found, linesOf } from './model';
import { rightOf, waitingOf } from './right';

/** A line that was picked. With `key` its key was pressed, and with `again` that key is held. */
export type Picked = { id: string; key: boolean; again: boolean };
/** Long enough for a burst of changes, and too short to see a menu that is behind. */
const SETTLES = 200;
/** A key that the page left alone comes back from the menu within this time. */
const RETURNS = 1_000;
const RIGHT = 'right';
const WAITING = 'pr';

const inText = () =>
  document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;

export function Menus({ sift, seen }: { sift: Sift; seen: Seen }) {
  const right = useRef<Entries>([]);
  const drawn = useRef('');
  /** What was marked before the press. A right-click on a Mac marks the word under it, which you did not ask for. */
  const marked = useRef('');
  /** The last key with ⌘ that the page heard of, and when. */
  const heard = useRef({ key: '', at: -RETURNS });

  /** Presses the key in the page, where its own rules decide. */
  const press = (chord: string, held = false) =>
    void (document.activeElement ?? document.body).dispatchEvent(asKey(chord, held));
  // Only the browser knows what was typed, and this is its one way to take it back.
  const undo = () => (inText() ? document.execCommand('undo') : press('⌘z'));
  const bar = (): Menu[] => {
    const all = sift.calm.focused ? commandsOf(sift) : [...commandsOf(sift), ...seen.actions()];
    return [...barOf(sift, all, undo), { name: 'Help', lines: helpOf(sift, all) }];
  };
  const draw = useEffectEvent(() => {
    const menus = bar().map((m) => ({ name: m.name, lines: linesOf(m.lines, m.name, true) }));
    const waiting = linesOf(waitingOf(sift), WAITING, true);
    const text = JSON.stringify([menus, waiting]);
    if (text === drawn.current) return;
    drawn.current = text;
    api.drawMenus(menus, waiting).catch(sift.notices.say);
  });
  // Nearly everything can change a line, so it looks after each change, once it is quiet.
  useEffect(() => {
    const t = setTimeout(() => draw(), SETTLES);
    return () => clearTimeout(t);
  });

  const open = useEffectEvent((e: MouseEvent) => {
    if (!(e.target instanceof Element)) return;
    const words = getSelection()?.toString() ?? '';
    const entries = rightOf(sift, seen, e.target, words === marked.current ? words.trim() : '');
    if (!entries) return;
    // Without this macOS shows the menu of a web page. Its Reload would lose what still waits to go to GitHub.
    e.preventDefault();
    right.current = entries;
    const lines = linesOf(entries, RIGHT, false);
    if (lines.length) api.popMenu(lines).catch(sift.notices.say);
  });
  const pick = useEffectEvent(({ id, key, again }: Picked) => {
    const under = id.slice(0, id.indexOf('/'));
    const lines =
      under === RIGHT
        ? right.current
        : under === WAITING
          ? waitingOf(sift)
          : (bar().find((m) => m.name === under)?.lines ?? []);
    const line = found(lines, under, id);
    if (!line) return;
    const chord = chordOf(line);
    // Also a line that was chosen with ⏎, which is a key, but not its own.
    if (!line.key || !chord) return void (again || line.run?.());
    const back = heard.current.key === line.key && performance.now() - heard.current.at < RETURNS;
    if (!key && !back) return line.run?.();
    // The undo of a text box is the one key that the page leaves to macOS.
    if (line.key === 'undo' && inText()) return void undo();
    // What the page heard before the menu did, it has decided about already.
    if (!back) press(chord, again);
  });
  useEffect(() => {
    const menu = (e: MouseEvent) => open(e);
    const hear = (e: KeyboardEvent) => {
      if (e.isTrusted && e.metaKey) heard.current = { key: pressed(e) ?? '', at: performance.now() };
    };
    const down = () => void (marked.current = getSelection()?.toString() ?? '');
    addEventListener('mousedown', down, true);
    addEventListener('contextmenu', menu);
    addEventListener('keydown', hear, true);
    const off = listen<Picked>('menu', (e) => pick(e.payload));
    return () => {
      removeEventListener('mousedown', down, true);
      removeEventListener('contextmenu', menu);
      removeEventListener('keydown', hear, true);
      void off.then((f) => f());
    };
  }, []);
  return null;
}
