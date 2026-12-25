import { useEffect, useState } from 'react';
import type { Reading } from '../app/useReading';
import type { Rows } from '../app/useRows';
import type { Spot } from './code';

/** Going to a line in a PR that may not be the one on screen: it waits until that PR is. */
export function useLine({ pr }: Rows, { jump }: Reading) {
  const [to, setTo] = useState<(Spot & { key: string }) | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the PR is there, with the newest way to jump
  useEffect(() => {
    if (!to || !pr) return;
    setTo(null);
    // Another PR was chosen in the meantime.
    if (pr.key === to.key) jump(to.path, to);
  }, [to, pr]);
  return setTo;
}
