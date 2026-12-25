import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';
import type { PrRef } from './ref';

export type Use = { path: string; line: number; text: string };
/** `from` is the date of an older copy of the target branch, and null when it is the code of the PR itself. */
export type Found = { uses: Use[]; more: boolean; from: string | null };

export const uses = {
  /** Null when the code is not on this Mac. */
  whoUses: (pr: PrRef, commit: string, base: string, name: string) =>
    invoke<Found | null>('who_uses', { pr, commit, base, name }),
  getCode: (pr: RawPr) => invoke<void>('get_code', { pr }),
};
