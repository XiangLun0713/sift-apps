import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

export type Decision = 'approve' | 'comment';
/** A guess that you have decided on, so it is open. `pr` is named as `keyOf` names it. */
export type Opened = { pr: string; guessed: Decision; decided: Decision };
/** Which way a guess goes is only in `opened`, which is empty until you have decided. */
export type Sealed = { sure: number; opened: Opened | null };
/** `last` is newest first. `always` is how often always guessing "approve" would have been right. */
export type Score = { last: Opened[]; right: number; always: number; enough: number; beats: boolean };
export type ToGuess = { pr: PrRef; commit: string; facts: string[]; looked: boolean };
/** `renew` lets what Sift learnt since change a guess about the same facts. */
type Asked = ToGuess & { renew: boolean };

/** Sift's guess of what you will decide. It stays on this Mac, and Claude is never asked. */
export const guess = {
  guesses: (prs: Asked[]) => invoke<{ sealed: Record<string, Sealed>; score: Score }>('guesses', { prs }),
  decided: (pr: PrRef, commit: string, decision: Decision) =>
    invoke<Opened | null>('decided', { pr, commit, decision }),
};
