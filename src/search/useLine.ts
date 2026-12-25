import { useEffect, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { goLine } from '../reading-aids/goLine';
import type { Trail } from '../reading-aids/useTrail';
import type { Spot } from './code';

/** Going to a line in a PR that may not be the one on screen: it waits until that PR is. */
export function useLine({ pr }: Rows, pane: Pane, reading: Reading, trail: Trail, scroll: Scroll, { say }: Notices) {
  const [to, setTo] = useState<(Spot & { key: string }) | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the PR is there, with the newest of the rest
  useEffect(() => {
    if (!to || !pr) return;
    setTo(null);
    // Another PR was chosen in the meantime.
    if (pr.key !== to.key) return;
    goLine({ pr, pane, reading, trail, scroll }, { line: to.line, text: to.words }).then((how) => {
      if (how !== 'there') say('That line is no longer in this PR');
    }, say);
  }, [to, pr]);
  return setTo;
}
