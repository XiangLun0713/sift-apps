import { useRef } from 'react';
import type { Notices } from '../app/useNotices';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { fileKey } from '../model';
import { goLine } from '../reading-aids/goLine';
import { repoOf } from '../reading-aids/guard';
import type { Trail } from '../reading-aids/useTrail';
import type { Draft } from '../talk';
import type { Scripts } from './useScripts';

/**
 * Stops an approval once for each script that found something in the PR, and shows the line instead. True when it did.
 * A script whose comment is already in your draft has done its work.
 */
export function useScriptStop(
  { pr }: Rows,
  draft: Draft | undefined,
  scripts: Scripts,
  pane: Pane,
  reading: Reading,
  trail: Trail,
  scroll: Scroll,
  { say }: Notices,
) {
  const shown = useRef(new Set<string>());
  return () => {
    if (!pr) return false;
    const nameOf = (id: string) => `${id} ${fileKey(pr.raw)}`;
    const first = (id: string) => !shown.current.has(nameOf(id));
    if (!pr.files) {
      if (!first('files') || !scripts.all.some((s) => !s.repo || s.repo === repoOf(pr))) return false;
      shown.current.add(nameOf('files'));
      say('Your scripts have not seen the files of this PR yet');
      return true;
    }
    const hit = scripts
      .foundIn(pr)
      .find(({ script }) => first(script.id) && !draft?.notes.some((n) => n.text.trim() === script.say));
    if (!hit) return false;
    shown.current.add(nameOf(hit.script.id));
    void goLine(
      { pr, pane, reading, trail, scroll },
      { line: { path: hit.path, n: hit.line, side: 'new' }, text: hit.text },
    );
    say(`Your script found “${hit.script.find}”. Look at it, then approve again.`);
    return true;
  };
}
