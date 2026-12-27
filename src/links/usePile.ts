import { useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { called, nameOf } from '../model';
import { useSetting } from '../settings';
import { type Address, pasted } from './address';
import { owned } from './owned';

const inText = (e: Event) => e.target instanceof Element && !!e.target.closest('input,textarea,[contenteditable]');
const same = (a: Address, b: Address) => nameOf(a.owner, a.repo, a.number) === nameOf(b.owner, b.repo, b.number);

/**
 * PRs that came in together, from the tabs of your browser or from ⌘V outside a text box, until you have opened them.
 * The clipboard is only read when you paste.
 */
export function usePile({ config, moves, sheet, notices, queue: { status } }: Sift) {
  const [pile, setPile] = useSetting<Address[]>('pile', []);
  const open = (at: Address) => {
    notices.say(`Opening ${called(nameOf(at.owner, at.repo, at.number))}`);
    moves.openRef(at, at.spot);
  };
  const show = () => sheet.setPanel(sheetOf('links'));
  const add = (all: Address[]) => {
    setPile((old) => [...all, ...old.filter((o) => !all.some((a) => same(a, o)))]);
    // Another sheet can hold something you typed. The button above the list shows these too.
    if (!sheet.panel) show();
    else notices.say(`${all.length} ${all.length === 1 ? 'link' : 'links'} came in`);
  };
  const taken = useRef(0);
  useEffect(() => {
    if (!status || status.piles === taken.current) return;
    taken.current = status.piles;
    if (status.pile.length) add(status.pile);
  });
  const latest = useRef((_: ClipboardEvent) => {});
  latest.current = (e) => {
    if (sheet.panel || inText(e) || !e.clipboardData) return;
    const all = pasted(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html'));
    if (!all.length) return;
    e.preventDefault();
    if (all.length === 1 && owned(config, all[0]!)) open(all[0]!);
    else add(all);
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => latest.current(e);
    // WebKit only offers Paste outside a text box to a page that asks for it this way.
    const offer = (e: Event) => {
      if (!inText(e)) e.preventDefault();
    };
    addEventListener('paste', paste);
    addEventListener('beforepaste', offer);
    return () => {
      removeEventListener('paste', paste);
      removeEventListener('beforepaste', offer);
    };
  }, []);
  return { pile, open, show, drop: (at?: Address) => setPile((o) => (at ? o.filter((x) => !same(x, at)) : [])) };
}
