import { invoke } from '@tauri-apps/api/core';
import type { Image } from '../mention';
import type { ChangedFile, RawPr } from '../model';
import type { PrRef } from './ref';

export type Branch = { owner: string; repo: string; branch: string };
/** A branch of yours without a PR. `title` is the first line of its newest commit, `base` where it most likely goes. */
export type Pushed = { at: Branch; commit: string; title: string; base: string; pushed: string; commits: number };
/** What a PR from it would hold. The commits go from the oldest to the newest. `files` is null when there are too many.
 * `behind` counts the commits of the target it does not have. It can be cut between its commits when they are `straight`. */
export type BranchLook = {
  commits: { oid: string; text: string }[];
  files: ChangedFile[] | null;
  template: string;
  behind: number;
  straight: boolean;
};
export type NewPr = {
  commit: string;
  base: string;
  title: string;
  body: string;
  draft: boolean;
  people: string[];
  teams: string[];
  images: Image[];
};

/** Turning a branch you pushed into a PR. */
export const open = {
  pushedBranches: (me: string) => invoke<Pushed[]>('pushed_branches', { me }),
  lookAtBranch: ({ at, commit }: Pick<Pushed, 'at' | 'commit'>, base: string) =>
    invoke<BranchLook>('look_at_branch', { at, base, commit }),
  /** `pr` is the PR as it would be, with the number 0. */
  writeWords: (pr: RawPr, commits: string[], template: string) =>
    invoke<{ title: string; body: string }>('write_words', { pr, commits, template }),
  openPullRequest: (at: Branch, pr: NewPr) =>
    invoke<{ number: number; warning: string }>('open_pull_request', { at, new: pr }),

  // A stack, one step at a time. A step that was done before is not done twice.
  /** What is wrong with each name for a new branch. Empty for one that is free. */
  checkNames: (at: Branch, names: string[]) => invoke<string[]>('check_names', { at, names }),
  /** A new branch at one commit of the branch `at`, whose newest commit you saw is `tip`. */
  makeBranch: (at: Branch, tip: string, name: string, commit: string) =>
    invoke<void>('make_branch', { at, tip, name, commit }),
  openLayer: (at: Branch, pr: NewPr) => invoke<{ number: number; warning: string }>('open_layer', { at, new: pr }),
  /** Has your open PR go into another branch. */
  setTarget: (pr: PrRef, commit: string, was: string, base: string) =>
    invoke<void>('set_target', { pr, commit, was, base }),
  /** Whether GitHub has stacks of its own for this repository. False while that is turned off. */
  canJoin: (at: PrRef) => invoke<boolean>('can_join', { at }),
  joinStack: (at: PrRef, numbers: number[]) => invoke<void>('join_stack', { at, numbers }),
};
