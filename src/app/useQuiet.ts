import { useEffect } from 'react';
import { api } from '../api';
import type { Notices } from './useNotices';

/**
 * While a PR that you have to decide on is in front of you, Sift only answers what you press, offers Undo and says what
 * failed. The reason is in `docs/why/quiet-while-you-review.md`.
 */
export function useQuiet({ setQuiet, say }: Notices, reviewing: boolean, settled: boolean) {
  // At the start the first PR is about to open.
  const quiet = reviewing || !settled;
  useEffect(() => setQuiet(quiet), [quiet, setQuiet]);
  useEffect(() => void api.setReviewing(reviewing).catch(say), [reviewing, say]);
  return reviewing;
}
