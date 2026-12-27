import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** The PR that brought a commit. */
export type By = { pr: PrRef; title: string; who: string };
/** `name` is empty when there were too many checks to name. */
export type FailedCheck = { name: string; url: string };
/** `sure` is false when a PR in `with` may be the cause too, or when the checks never ran before. */
export type AfterState =
  | { is: 'waiting'; running: boolean }
  | { is: 'green' }
  | { is: 'broke'; checks: FailedCheck[]; sure: boolean; with: By[] }
  | { is: 'before'; checks: FailedCheck[]; by: By | null };
/** A merged PR of yours. `commit` is what it became on `base`, and `revert` the number of the one you opened. */
export type Merged = {
  pr: PrRef;
  title: string;
  base: string;
  commit: string;
  at: string;
  state: AfterState;
  revert: number | null;
};

/** Your PRs after their merge. */
export const after = {
  mergedPrs: () => invoke<Merged[]>('merged_prs'),
  stopFollowing: (pr: PrRef) => invoke<void>('stop_following', { pr }),
  /** Gives the number of the new PR. */
  revert: (pr: PrRef, commit: string, title: string, body: string) =>
    invoke<number>('revert', { pr, commit, title, body }),
};
