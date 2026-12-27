import { invoke } from '@tauri-apps/api/core';
import type { Image } from '../mention';
import type { ChangedFile, RawPr } from '../model';

export type Branch = { owner: string; repo: string; branch: string };
/** A branch of yours without a PR. `title` is the first line of its newest commit, `base` where it most likely goes. */
export type Pushed = { at: Branch; commit: string; title: string; base: string; pushed: string; commits: number };
/** What a PR from it would hold. The commits go from the oldest to the newest. `files` is null when there are too many. */
export type BranchLook = { commits: { oid: string; text: string }[]; files: ChangedFile[] | null; template: string };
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
  lookAtBranch: ({ at, commit }: Pushed, base: string) => invoke<BranchLook>('look_at_branch', { at, base, commit }),
  /** `pr` is the PR as it would be, with the number 0. */
  writeWords: (pr: RawPr, commits: string[], template: string) =>
    invoke<{ title: string; body: string }>('write_words', { pr, commits, template }),
  openPullRequest: (at: Branch, pr: NewPr) =>
    invoke<{ number: number; warning: string }>('open_pull_request', { at, new: pr }),
};
