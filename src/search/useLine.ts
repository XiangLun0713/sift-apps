import { useEffect, useState } from 'react';
import type { Notices } from '../app/useNotices';
import type { Rows } from '../app/useRows';
import type { ToLine } from '../reading-aids/goLine';
import type { Spot } from './code';

/** Going to a line in a PR that may not be the one on screen: it waits until that PR is. */
export function useLine({ pr }: Rows, toLine: ToLine, { say }: Notices) {
  const [to, setTo] = useState<(Spot & { key: string }) | null>(null);
  useEffect(() => {
    if (!to || !pr) return;
    setTo(null);
    // Another PR was chosen in the meantime.
    if (pr.key !== to.key) return;
    toLine({ line: to.line, text: to.words }).then((how) => {
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once, when the PR is there, with the newest of the rest
      if (how !== 'there') say('That line is no longer in this PR');
    }, say);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [to, pr]);
  return setTo;
}
