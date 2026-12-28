import { useEffect, useRef } from 'react';
import { PAGE } from '../allowed/useAllowed';
import { api } from '../api';
import type { Config } from '../config';
import { fromAddress, toAddress } from '../links/address';
import { owned } from '../links/owned';
import type { Moves } from './useMoves';
import type { Notices } from './useNotices';

/** A link to a PR opens here. Any other link, or one pressed with ⌘, opens in the browser, never in this window. */
export function useLinks(config: Config, { openRef, openPage }: Moves, { say, suggest }: Notices) {
  const latestPage = useRef(openPage);
  latestPage.current = openPage;
  const follow = (e: MouseEvent, href: string) => {
    const at = fromAddress(href);
    if (at && !e.metaKey && owned(config, at)) return openRef(at, at.spot);
    api.browse(at ? toAddress(at) : href).catch(say);
    if (at && !e.metaKey)
      suggest('You have not allowed this repository, so your browser has the PR', {
        name: 'Choose repositories',
        run: () => latestPage.current(PAGE),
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
