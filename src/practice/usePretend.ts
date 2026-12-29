import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { pressed } from '../keys';
import type { Pr } from '../model';
import { TYPES } from '../panels/follow';
import { toLines } from '../patch';
import type { Plain } from './board/act';
import { PRS } from './board/prs';

export const PRETEND = 'pretend';
/** Longer than this, and the key is held. A tap opens the help. */
const HELD = 350;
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
  const { running, focus } = rows;
  const free = !panel && focus !== 'asking' && !(running && !running.set[running.at]) && !calm.focused;
  const open = panel === sheetOf(PRETEND);
  const latest = useRef({ free, open, held, say: notices.say });
  latest.current = { free, open, held, say: notices.say };
  useEffect(() => {
    let code = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const down = (e: KeyboardEvent) => {
      if (e.code === code && e.repeat) {
        e.preventDefault();
        return e.stopPropagation();
      }
      const types = e.target instanceof Element && e.target.matches(TYPES);
      if (!latest.current.free || types || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (pressed(e) !== 'help') return;
      // The main screen would open the help now. It waits to see how long this lasts.
      e.preventDefault();
      e.stopPropagation();
      code = e.code;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        setHeld(true);
        setPanel(sheetOf(PRETEND));
      }, HELD);
    };
    const up = (e: KeyboardEvent) => {
      if (!code || e.code !== code) return;
      code = '';
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
        return setPanel('help');
      }
      if (!latest.current.open || !latest.current.held) return;
      setPanel(null);
      latest.current.say('That was only pretend. Nothing happened.');
    };
    // Nobody hears the key come up in another window. What is open then stays, with a button to stop it.
    const away = () => {
      code = '';
      clearTimeout(timer);
      timer = undefined;
      setHeld(false);
    };
    addEventListener('keydown', down, true);
    addEventListener('keyup', up, true);
    addEventListener('blur', away);
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', down, true);
      removeEventListener('keyup', up, true);
      removeEventListener('blur', away);
    };
  }, [setPanel]);
  useEffect(() => {
    if (!open) setHeld(false);
  }, [open]);
  return { held };
}
