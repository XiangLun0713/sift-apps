import { listen } from '@tauri-apps/api/event';
import { useEffect, useEffectEvent, useRef } from 'react';
import { api } from '../api';
import { commandsOf } from '../app/actions';
import type { Sift } from '../app/useSift';
import type { Seen } from '../feature';
import { type KeyId, pressed } from '../keys';
import { barOf, helpOf, type Menu } from './bar';
import { asKey, type Entries, found, linesOf } from './model';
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
  /** The last key with ⌘ that the page heard of, and when. */
  const heard = useRef({ key: '', at: -RETURNS });

  /** Presses the key in the page, where its own rules decide. */
  const press = (key: KeyId, held = false) => {
    const e = asKey(key, held);
    if (e) (document.activeElement ?? document.body).dispatchEvent(e);
  };
  // Only the browser knows what was typed, and this is its one way to take it back.
  const undo = () => (inText() ? document.execCommand('undo') : press('undo'));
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
    const entries = rightOf(sift, seen, e.target);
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
    if (!line.key) return void (again || line.run?.());
    const back = heard.current.key === line.key && performance.now() - heard.current.at < RETURNS;
    if (!key && !back) return line.run?.();
    // The undo of a text box is the one key that the page leaves to macOS.
    if (line.key === 'undo' && inText()) return void undo();
    // What the page heard before the menu did, it has decided about already.
    if (!back) press(line.key, again);
  });
  useEffect(() => {
    const menu = (e: MouseEvent) => open(e);
    const hear = (e: KeyboardEvent) => {
      if (e.isTrusted && e.metaKey) heard.current = { key: pressed(e) ?? '', at: performance.now() };
    };
    addEventListener('contextmenu', menu);
    addEventListener('keydown', hear, true);
    const off = listen<Picked>('menu', (e) => pick(e.payload));
    return () => {
      removeEventListener('contextmenu', menu);
      removeEventListener('keydown', hear, true);
      void off.then((f) => f());
    };
  }, []);
  return null;
}
