import { useEffect, useState } from 'react';
import { api, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { keyOf } from '../model';
import { pageOf } from '../shell/slots';
import { NOT_NOW, openTerminal } from '../terminal/open';
import type { StackState } from './useStack';

/** Rebasing the stack onto the newest code. Sift only types the command in its terminal, and you press ⏎. */
export function useRebase({ config, rows, moves, queue, notices }: Sift, { layers, open, goLayer }: StackState) {
  /** The PR in whose folder it is typed. */
  const [to, setTo] = useState<string>();
  // It moves every branch of the stack, so all of them have to be yours, and none may stand on it that Sift does not know.
  const forks = !open?.whole || open.whole.forks;
  const can = layers.length > 1 && !forks && !!queue.me && layers.every((l) => l.pr.author?.login === queue.me);
  const { pr } = rows;
  useEffect(() => {
    if (!to || !pr) return;
    setTo(undefined);
    if (pr.key !== to) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once, when that PR is there
    api.typeInTerminal(refOf(pr.raw), 'rebase').then(openTerminal, notices.say);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [to, pr?.key]);
  return {
    can,
    on: config.terminal,
    go: () => {
      if (!config.terminal) return moves.openPage(pageOf('terminal', 'terminal'), 'Terminal');
      // It would be typed where you cannot see it.
      if (rows.running) return notices.say(NOT_NOW());
      const top = keyOf(layers.at(-1)!.pr);
      setTo(top);
      goLayer(top);
    },
  };
}
