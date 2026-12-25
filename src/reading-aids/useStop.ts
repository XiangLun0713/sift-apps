import { useRef } from 'react';
import type { Notices } from '../app/useNotices';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { fileKey } from '../model';
import { goLine } from './goLine';
import { repoOf } from './guard';
import type { Guards } from './useGuards';
import type { Trail } from './useTrail';

/** Stops an approval once for each guarded line that the PR changes, and shows the line instead. True when it did. */
export function useStop(
  { pr }: Rows,
  guards: Guards,
  pane: Pane,
  reading: Reading,
  trail: Trail,
  scroll: Scroll,
  { say }: Notices,
) {
  const shown = useRef(new Set<string>());
  return () => {
    const nameOf = (id: string) => `${id} ${pr && fileKey(pr.raw)}`;
    if (pr && !pr.files && !shown.current.has(nameOf('files')) && guards.all.some((g) => g.repo === repoOf(pr))) {
      shown.current.add(nameOf('files'));
      say('Sift has not seen the files of this PR yet, and you guard a line in this repository');
      return true;
    }
    const hit = pr && guards.hits(pr).find((h) => !shown.current.has(nameOf(h.guard.id)));
    if (!hit) return false;
    shown.current.add(nameOf(hit.guard.id));
    if (hit.line === null) {
      say(`GitHub gives no text for ${hit.path}, where you guard a line. Check it, then approve again.`);
      return true;
    }
    void goLine(
      { pr, pane, reading, trail, scroll },
      { line: { path: hit.path, n: hit.line, side: 'old' }, text: hit.guard.text },
    );
    say(
      `This PR ${hit.sure ? 'changes a line you guard' : 'may change a line you guard'}. Look at it, then approve again.`,
    );
    return true;
  };
}
