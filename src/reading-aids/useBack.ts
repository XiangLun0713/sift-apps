import { useEffect } from 'react';
import { refFrom } from '../api';
import type { Sift } from '../app/useSift';
import { isRow } from '../shell/slots';
import { goLine } from './goLine';
import type { Left } from './useTrail';

/** Back to the line you left, also in another PR. */
export function useBack(sift: Sift) {
  const { trail, rows, moves, notices, pane, reading, scroll } = sift;
  const { pr, selected, running } = rows;
  const arrive = async ({ at }: Left) => {
    trail.back.current = null;
    if (!pr || !at) return;
    const how = await goLine({ pr, pane, reading, trail, scroll }, at);
    if (how === 'near') notices.say('That line does not show here now. This is the closest one.');
    if (how === 'gone') notices.say('That file is no longer in this PR');
  };
  // Another PR has to be drawn first, and its files may still be on their way.
  useEffect(() => {
    const to = trail.back.current;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it waits for the PR it was sent to, and its files
    if (to?.id === selected && (!pr || pr.files)) void arrive(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it waits for the PR it was sent to, and its files
  }, [selected, pr?.files]);
  return () => {
    const to = trail.last();
    if (!to) return notices.say('You have not left a line yet');
    trail.back.current = to;
    if (to.id === selected) return void arrive(to);
    const inFocus = running?.set.indexOf(to.id) ?? -1;
    if (running && inFocus >= 0) return moves.goFocus({ ...running, at: inFocus });
    if (isRow(to.id) || to.id.startsWith('stack:')) return moves.select(to.id);
    moves.openRef(refFrom(to.id));
  };
}
