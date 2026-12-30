import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { api, type Updates } from '../api';
import type { Moves } from '../app/useMoves';
import type { Notices } from '../app/useNotices';
import { keep } from '../same';
import { useSetting } from '../settings';
import { pageOf } from '../shell/slots';

export type UpdateState = ReturnType<typeof useUpdates>;
/** New versions of Sift. `open` says what you are in the middle of. While it does, nothing is offered or started again. */
export function useUpdates(
  open: string,
  { openPage }: Moves,
  { message, say, tell, quiet, suggest, setProblem }: Notices,
) {
  const [state, setState] = useState<Updates>();
  /** The version you were told of, so that each one is said once. */
  const [told, setTold] = useSetting('update-told', '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () =>
      void api.updates().then(
        (u) => setState((old) => keep(old, u)),
        () => {},
      );
    load();
    const off = listen('updates', load);
    return () => void off.then((f) => f());
  }, []);
  const arrived = useEffectEvent((version: string, newer: boolean) => {
    if (!newer) return tell(`You are back on Sift ${version}`);
    tell(`This is Sift ${version}`, { name: "What's new", run: () => openPage(pageOf('news', 'news')) });
  });
  // Once for each start, because the answer is given only once.
  useEffect(() => {
    api.cameUp().then(
      (came) => {
        if (came) arrived(came.version, came.newer);
      },
      () => {},
    );
  }, []);

  const start = useCallback(
    async (go: () => Promise<void>) => {
      if (open) return say(`Sift waits until ${open}`);
      setBusy(true);
      try {
        await go();
      } catch (e) {
        setProblem(String(e));
      } finally {
        setBusy(false);
      }
    },
    [open, say, setProblem],
  );
  const restart = () => void start(api.restartToUpdate);
  const back = () => void start(api.backAVersion);

  const ready = state?.ready;
  useEffect(() => {
    // The title bar shows it all the while.
    if (!ready || ready === told || open || quiet || message) return;
    setTold(ready);
    suggest(`Sift ${ready} is ready`, { name: 'Restart', run: () => void start(api.restartToUpdate) });
  }, [ready, told, open, quiet, message, setTold, suggest, start]);
  return { state, open, busy, restart, back };
}
