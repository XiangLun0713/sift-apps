import type { At } from '../api';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';

/** To a line of this PR, as from a place in the brief. */
export const goTo =
  (sift: Sift, { key }: Pr) =>
  ({ path, line }: At) => {
    sift.trail.leave(key);
    sift.goTo({ key, line: { path, n: line, side: 'new' }, words: '' });
  };
