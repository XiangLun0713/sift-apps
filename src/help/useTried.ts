import { useEffect } from 'react';
import type { Sift } from '../app/useSift';
import { pressed } from '../keys';
import { TYPES } from '../panels/follow';
import { isPage } from '../shell/slots';
import { remember } from './tried';

/** A row of ⌘K or a button that shows its key says by it what it does. */
function rememberIn(at: Element | null | undefined) {
  if (!at) return;
  const key = at.querySelector<HTMLElement>('kbd[data-key]')?.dataset.key;
  const name = at.matches('#pal .o') && at.querySelector('.z')?.textContent;
  if (key) remember(key);
  if (name && !at.querySelector('.grain')) remember(name);
}

/** Notes what you use, so that a tip is about something else. Nothing of it leaves this Mac. */
export function useTried({ rows, shell }: Sift) {
  const { selected } = rows;
  useEffect(() => {
    if (selected && isPage(selected)) remember(selected);
  }, [selected]);
  useEffect(() => shell.opened.forEach(remember), [shell.opened]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest('#pal')) {
        if (e.key === 'Enter') rememberIn(document.querySelector('#pal .o.on'));
        return;
      }
      if (e.repeat || at?.closest('dialog') || (!e.metaKey && at?.matches(TYPES))) return;
      const id = pressed(e);
      if (id) remember(id);
    };
    const click = (e: MouseEvent) => {
      // On made-up PRs nothing was used for real.
      if (e.target instanceof Element && !e.target.closest('.practice')) rememberIn(e.target.closest('button'));
    };
    addEventListener('keydown', down, true);
    addEventListener('click', click, true);
    return () => {
      removeEventListener('keydown', down, true);
      removeEventListener('click', click, true);
    };
  }, []);
}
