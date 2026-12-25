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

  const tools = useRef({ knownOf, hold, approveAway, idle: outbox.idle });
  tools.current = { knownOf, hold, approveAway, idle: outbox.idle };
  const busy = useRef(false);
  const free = ready && outbox.label === null;
  useEffect(() => {
    const [yes] = waiting;
    if (!yes || !free || busy.current) return;
    busy.current = true;
    const key = nameOf(yes.pr.owner, yes.pr.repo, yes.pr.number);
    /** False when it has to wait for its turn again. */
    const go = async () => {
      const { pr, known } = await tools.current.knownOf(key);
      const why = refuse(yes.commit, pr, known);
      if (why || !pr) {
        tools.current.hold(`yes ${key} ${yes.commit}`, key, why ?? '');
        return true;
      }
      // You may have approved another one meanwhile, and that one keeps its five seconds.
      if (!tools.current.idle()) return false;
      tools.current.approveAway(pr, finesOf(known.questions, known.fine));
      return true;
    };
    void go()
      .catch((e) => {
        say(e);
        return true;
      })
      .then((over) => {
        busy.current = false;
        // A new list also when nothing left it, so that this looks again.
        setWaiting((old) => old.slice(over ? 1 : 0));
      });
  }, [waiting, free, say]);
}
