import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type PhoneYes } from '../api';
import type { Sift } from '../app/useSift';
import { nameOf, type Pr } from '../model';
import { finesOf } from '../questions/stops';
import { type Known, refuse } from './read';

type Tools = {
  /** The PR now, and all that is known about it. */
  knownOf(key: string): Promise<{ pr: Pr | undefined; known: Known }>;
  hold(id: string, pr: string, why: string): void;
};
/**
 * Approves what you said yes to on the watch. One at a time and only when nothing else waits for its five seconds,
 * because a second one would cut the time to undo the first short.
 */
export function useYes(
  { queue: { ready }, review: { approveAway }, notices: { say, outbox } }: Sift,
  { knownOf, hold }: Tools,
) {
  const [waiting, setWaiting] = useState<PhoneYes[]>([]);
  const collect = useCallback(() => {
    api.phoneYes().then((came) => {
      if (came.length) setWaiting((old) => [...old, ...came]);
    }, say);
  }, [say]);
  useEffect(() => {
    collect();
    const off = listen('phone', collect);
    return () => void off.then((f) => f());
  }, [collect]);

  const tools = useRef({ knownOf, hold, approveAway });
  tools.current = { knownOf, hold, approveAway };
  const busy = useRef(false);
  const free = ready && outbox.label === null;
  useEffect(() => {
    const [yes] = waiting;
    if (!yes || !free || busy.current) return;
    busy.current = true;
    const key = nameOf(yes.pr.owner, yes.pr.repo, yes.pr.number);
    const go = async () => {
      const { pr, known } = await tools.current.knownOf(key);
      const why = refuse(yes.commit, pr, known);
      if (why || !pr) return tools.current.hold(`yes ${key} ${yes.commit}`, key, why ?? '');
      tools.current.approveAway(pr, finesOf(known.questions, known.fine));
    };
    go()
      .catch(say)
      .finally(() => {
        busy.current = false;
        setWaiting((old) => old.slice(1));
      });
  }, [waiting, free, say]);
}
