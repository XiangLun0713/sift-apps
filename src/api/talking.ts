import { invoke } from '@tauri-apps/api/core';
import type { Image } from '../mention';
import type { toReview } from '../talk';
import type { PrRef } from './ref';

export type Reaction = { content: string; count: number; mine: boolean };
export type Remark = {
  id: string;
  who: string;
  bot: boolean;
  at: string;
  review: string;
  html: string;
  hidden: boolean;
  reactions: Reaction[];
};
export type Extra = {
  id: string;
  thread: string;
  reactions: Reaction[];
  words: string | null;
  change: { from: number; to: number; text: string } | null;
};

/** What you say on a PR. */
export const talking = {
  review: (pr: PrRef, review: ReturnType<typeof toReview>) => invoke<void>('review', { pr, review }),
  reply: (pr: PrRef, thread: string, body: string) => invoke<void>('reply', { pr, thread, body }),
  resolve: (pr: PrRef, thread: string) => invoke<void>('resolve', { pr, thread }),
  talk: (pr: PrRef) => invoke<{ extras: Extra[]; remarks: Remark[] }>('talk', { pr }),
  say: (pr: PrRef, text: string, images: Image[]) => invoke<string>('say', { pr, text, images }),
  react: (pr: PrRef, comment: string, content: string, on: boolean) =>
    invoke<void>('react', { pr, comment, content, on }),
  applySuggestion: (pr: PrRef, comment: string, commit: string, text: string) =>
    invoke<void>('apply_suggestion', { pr, comment, commit, text }),
};
