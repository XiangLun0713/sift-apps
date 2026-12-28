import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';
import type { Risk } from '../risk';
import type { PrRef } from './ref';

/** What is left of an answer once Rust has looked up its line. One without `line` is about a line that was removed. */
export type Answer = { ask: string; word: string; path?: string; line?: number; text?: string };
export type Answers = { answers: Answer[]; unread: { path: string; why: 'text' | 'long' }[]; usd: number | null };
export type Rating = { risk: Risk; why: string[] };
/** Which of the two ratings was right, in your eyes. */
export type Truer = 'first' | 'second';
/** One version of a PR on your record. `pr` is named as `keyOf` names it, and `first` is the rating of Sift's rules. */
export type Weighed = { pr: string; code: string; title: string; first: Rating; said: Answers; truer: Truer | null };

/** The second judgement of risk. Only `src/weigh/` may use it, for the page of your own record. */
export const weigh = {
  /** Asks Claude, once for each version of the code, and puts the answers on your record. `alone` means that you did not
   * ask for it. In an hour that is off nothing is asked then, and the answer is false. */
  weigh: (pr: RawPr, first: Rating, alone: boolean) => invoke<boolean>('weigh', { pr, first, alone }),
  weighed: () => invoke<Weighed[]>('weighed'),
  setTruer: (pr: PrRef, code: string, truer: Truer | null) => invoke<void>('set_truer', { pr, code, truer }),
};
