import type { Pushed } from '../api';
import type { Sift } from '../app/useSift';
import { useStacking } from './stacking/useStacking';
import { useOpen } from './useOpen';

export type All = ReturnType<typeof useAll>;
/** Opening one PR from a branch, and making a stack. They share a sheet, so opening one puts the other away. */
export function useAll(sift: Sift) {
  const own = useOpen(sift);
  const stacking = useStacking(sift, own);
  const write = (b: Pushed) => {
    stacking.hide();
    own.write(b);
  };
  return { ...own, write, stacking };
}
