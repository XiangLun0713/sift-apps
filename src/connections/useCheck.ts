import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Look } from './states';

/** Asks this Mac and GitHub whether all works: once when the page opens, when you come back to it, and when you ask. */
export function useCheck(tell: (m: unknown) => void) {
  const [look, setLook] = useState<Look>({});
  const [busy, setBusy] = useState(true);
  const again = useCallback(() => {
    Promise.all([
      api.checkSift().then((found) => setLook((o) => ({ ...o, found }))),
      api.setupState().then((tools) => setLook((o) => ({ ...o, tools }))),
    ])
      .catch(tell)
      .finally(() => setBusy(false));
  }, [tell]);
  useEffect(() => {
    again();
    // You may have signed in or installed one meanwhile.
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [again]);
  const check = () => {
    tell('');
    setBusy(true);
    again();
  };
  return { look, busy, check };
}
