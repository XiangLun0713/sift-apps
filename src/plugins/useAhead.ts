import { useEffect, useRef } from 'react';
import type { Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { placeOf } from '../panels/layouts';
import type { Runs } from './runs';

/** You stayed on a PR this long, so nothing is waiting for the Mac. */
const QUIET = 500;

/** Whether you have this section open somewhere: in a place that is not folded, or unfolded in the brief. */
const isOpen = ({ shell, layout: { now } }: Sift, id: string) => {
  const place = placeOf(now, id);
  return place ? !now.folded.includes(place) : !now.hidden.includes(id) && shell.opened.includes(id);
};

/** What stands outside its own panel is always in sight, or soon. */
const isOutside = ({ fills }: Plugin) => fills.some((place) => place !== 'panel');

/** Runs the plugins you can see on the PRs in your lists, so that each is ready before you get there. */
export function useAhead(sift: Sift, shown: Plugin[], { ran, runAll, busy }: Runs) {
  const { items, mine, ready, status } = sift.queue;
  const { selected } = sift.rows;
  const open = shown.filter((p) => isOutside(p) || isOpen(sift, `plugins/${p.name}`)).map((p) => p.code);
  const codes = JSON.stringify(open);
  const quiet = ready && !status?.syncing;
  /** One round at a time. */
  const turn = useRef(Promise.resolve());
  useEffect(() => {
    if (!quiet || codes === '[]') return;
    let live = true;
    const prs = [...items, ...mine].flatMap((i) => i.prs).filter((p) => p.files);
    const round = async () => {
      for (const code of JSON.parse(codes) as string[]) {
        for (let left = prs.length + 1; live;) {
          const todo = prs.filter((p) => !ran(code, p));
          // A round that got nowhere is not worth another one.
          if (!todo.length || todo.length >= left) break;
          left = todo.length;
          await runAll(code, todo);
        }
      }
    };
    let t: ReturnType<typeof setTimeout>;
    const wait = () => {
      t = setTimeout(() => {
        // The PR you are on goes first.
        if (busy()) return wait();
        // Without an answer now, each PR is asked for once you open it.
        turn.current = turn.current.then(round).catch(() => {});
      }, QUIET);
    };
    wait();
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- going to another PR starts the wait again
  }, [codes, items, mine, quiet, selected, ran, runAll, busy]);
}
