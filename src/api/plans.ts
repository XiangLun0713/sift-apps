import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** An issue that may be a plan, as GitHub gives it. */
export type Issue = {
  repository: { name: string; owner: { login: string } };
  number: number;
  title: string;
  body: string;
  createdAt: string;
  author: { login: string } | null;
  /** The oldest first. */
  comments: { nodes: { author: { login: string; __typename?: string } | null; body: string; isMinimized: boolean }[] };
};
export type Place = { owner: string; repo: string };

/** Asking before there is code, in an issue. A plan is named as a PR is, because GitHub counts both together. */
export const plans = {
  plans: () => invoke<{ asked: Issue[]; mine: Issue[] }>('plans'),
  planRepos: () => invoke<Place[]>('plan_repos'),
  askPlan: ({ owner, repo }: Place, plan: { title: string; body: string; people: string[] }) =>
    invoke<{ number: number; warning: string }>('ask_plan', { at: { owner, repo, number: 0 }, plan }),
  /** `read` is the text you answer. When it has changed, nothing is posted. */
  answerPlan: (at: PrRef, read: string, text: string) => invoke<void>('answer_plan', { at, read, text }),
  takeBackPlan: (at: PrRef) => invoke<void>('take_back_plan', { at }),
};
