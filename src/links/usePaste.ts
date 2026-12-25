import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { called, nameOf } from '../model';
import { type Address, pasted } from './address';
import { owned } from './owned';

const inText = (e: Event) => e.target instanceof Element && !!e.target.closest('input,textarea,[contenteditable]');

/** ⌘V outside a text box opens the PR that was copied. The clipboard is only read then. */
export function usePaste({ config, moves, sheet, notices }: Sift) {
  /** The PRs of the last paste, when there was more than one or Sift does not show it. */
  const [several, setSeveral] = useState<Address[]>([]);
  const open = (at: Address) => {
    notices.say(`Opening ${called(nameOf(at.owner, at.repo, at.number))}`);
    moves.openRef(at, at.spot);
  };
  const latest = useRef((_: ClipboardEvent) => {});
  latest.current = (e) => {
    if (sheet.panel || inText(e) || !e.clipboardData) return;
    const all = pasted(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html'));
    if (!all.length) return;
    e.preventDefault();
    if (all.length === 1 && owned(config, all[0]!)) return open(all[0]!);
    setSeveral(all);
    sheet.setPanel(sheetOf('links'));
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
  return { several, open };
}
