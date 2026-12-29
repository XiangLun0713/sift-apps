import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { pressed } from '../keys';
import type { Pr } from '../model';
import { TYPES } from '../panels/follow';
import { toLines } from '../patch';
import { pageOf } from '../shell/slots';
import type { Plain } from './board/act';
import { PRS } from './board/prs';

export const PRETEND = 'pretend';
/** Longer than this, and the key is held. A tap opens the help. */
const HELD = 350;
const MODIFIERS = ['Shift', 'Control', 'Alt', 'CapsLock'];
const MOST = { prs: 9, lines: 10, letters: 90 };

/** The first change of a PR, as text. */
function codeOf({ files }: Pr): Plain['code'] {
  const patch = files?.find((f) => f.patch)?.patch;
  if (!patch) return [];
  const lines = toLines(patch).filter((l) => 'type' in l);
  const first = Math.max(0, lines.findIndex((l) => l.type !== ' ') - 2);
  return lines
    .slice(first, first + MOST.lines)
    .map(({ type, text }) => [type === ' ' ? '' : type, text.slice(0, MOST.letters)]);
}
/** What is on your screen, as words alone. The drawing gets nothing else, so it cannot do anything to a real one. */
export function plainOf({ rows, queue }: Sift): { prs: Plain[]; at: number } {
  const all = [...queue.items, ...queue.mine].flatMap((i) => i.prs);
  const listed = rows.ids.flatMap((id) => all.find((p) => p.key === id) ?? []);
  const from = Math.max(0, listed.findIndex((p) => p.key === rows.selected) - 2);
  const prs = listed.slice(from, from + MOST.prs);
  if (!prs.length) return { prs: PRS, at: 0 };
  return {
    prs: prs.map((p) => ({ title: p.title, author: p.author, risk: p.risk, code: codeOf(p) })),
    at: Math.max(
      0,
      prs.findIndex((p) => p.key === rows.selected),
    ),
  };
}

/** Tells a tap on ? from holding it. The tap opens the help as ever, and holding it lasts until you let go. */
export function usePretend({ sheet, rows, calm, notices }: Sift) {
  /** Whether letting go ends it. Not when it was opened with a button. */
  const [held, setHeld] = useState(false);
  const { panel, setPanel } = sheet;
  const { running, focus, selected } = rows;
  // On the page of the keyboard, ? can be the key you are giving to something. There only the help opens.
  const free =
    !panel &&
    selected !== pageOf('keyboard', 'keys') &&
    focus !== 'asking' &&
    !(running && !running.set[running.at]) &&
    !calm.focused;
  const open = panel === sheetOf(PRETEND);
  const latest = useRef({ free, open, say: notices.say });
  latest.current = { free, open, say: notices.say };
  /** The key that is down, what waits to see if it is held, and whether letting go still has something to end. */
  const now = useRef<{ code: string; timer?: ReturnType<typeof setTimeout>; began: boolean }>({
    code: '',
    began: false,
  });
  useEffect(() => {
    const k = now.current;
    const quiet = () => {
      clearTimeout(k.timer);
      k.timer = undefined;
    };
    const begin = () => {
      quiet();
      k.began = true;
      setHeld(true);
      setPanel(sheetOf(PRETEND));
    };
    // Nobody hears the key come up in another window. What is open then stays, with a button to stop it.
    const away = () => {
      quiet();
      k.code = '';
      setHeld(false);
    };
    const down = (e: KeyboardEvent) => {
      // macOS tells of no key that comes up while ⌘ is down. So from here on a button can stop it too.
      if (e.key === 'Meta') return k.timer ? away() : setHeld(false);
      if (k.code && !latest.current.open && !MODIFIERS.includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        // With ? down no other key is real, also before the drawing is there. So it comes at once.
        if (e.code !== k.code && k.timer) begin();
        return;
      }
      const types = e.target instanceof Element && e.target.matches(TYPES);
      if (!latest.current.free || types || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (pressed(e) !== 'help') return;
      // The main screen would open the help now. It waits to see how long this lasts.
      e.preventDefault();
      e.stopPropagation();
      k.code = e.code;
      quiet();
      k.timer = setTimeout(begin, HELD);
    };
    const up = (e: KeyboardEvent) => {
      if (!k.code || e.code !== k.code) return;
      k.code = '';
      if (k.timer) {
        quiet();
        return setPanel('help');
      }
      if (!k.began) return;
      k.began = false;
      setHeld(false);
      setPanel(null);
      latest.current.say('That was only pretend. Nothing happened.');
    };
    addEventListener('keydown', down, true);
    addEventListener('keyup', up, true);
    addEventListener('blur', away);
    return () => {
      quiet();
      removeEventListener('keydown', down, true);
      removeEventListener('keyup', up, true);
      removeEventListener('blur', away);
    };
  }, [setPanel]);
  useEffect(() => {
    if (!open) return;
    const k = now.current;
    return () => {
      k.code = '';
      k.began = false;
      setHeld(false);
    };
  }, [open]);
  return { held };
}
