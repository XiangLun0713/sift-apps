import { useEffect, useRef } from 'react';
import { api } from '../api';
import type { Config } from '../config';
import { sheetOf } from '../feature';
import { fromAddress, toAddress } from '../links/address';
import { owned } from '../links/owned';
import type { Moves } from './useMoves';
import type { Notices } from './useNotices';
import type { PanelState } from './usePanel';

/** A link to a PR opens here. Any other link, or one pressed with ⌘, opens in the browser, never in this window. */
export function useLinks(config: Config, { openRef }: Moves, { setPanel }: PanelState, { say, suggest }: Notices) {
  const follow = (e: MouseEvent, href: string) => {
    const at = fromAddress(href);
    if (at && !e.metaKey && owned(config, at)) return openRef(at, at.spot);
    api.browse(at ? toAddress(at) : href).catch(say);
    if (at && !e.metaKey)
      suggest('You have not allowed this repository, so your browser has the PR', {
        name: 'Choose repositories',
        run: () => setPanel(sheetOf('allowed')),
      });
  };
  const latest = useRef(follow);
  latest.current = follow;
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (a) {
        e.preventDefault();
        if (a.protocol === 'https:') latest.current(e, a.href);
      }
      // A clicked button must not swallow the next space or enter. One in a sheet it opened keeps the focus.
      const now = document.activeElement;
      if (e.detail && now instanceof HTMLButtonElement && e.composedPath().includes(now)) now.blur();
    };
    addEventListener('click', click);
    return () => removeEventListener('click', click);
  }, []);
}
