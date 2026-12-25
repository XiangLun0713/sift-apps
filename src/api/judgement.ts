import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** A PR whose files Sift still has, at the newest version it saw. */
export type KnownPr = PrRef & { commit: string };

/** What you care about, how many comments of Claude you decided on, and how many it takes before it can suggest. */
export type TastePage = { lines: string[]; decided: number; enough: number };
export type Suggested = { line: string; why: string };

/** What Sift takes from your own decisions. */
export const judgement = {
  pastPrs: () => invoke<KnownPr[]>('past_prs'),
  /** The files as text, or null when they are gone meanwhile. Never asks GitHub. */
  pastFiles: (pr: PrRef, commit: string) => invoke<string | null>('past_files', { pr, commit }),
  tastePage: () => invoke<TastePage>('taste_page'),
  /** Gives the lines as they are stored, without empty or repeated ones. */
  saveTaste: (lines: string[]) => invoke<string[]>('save_taste', { lines }),
  /** Asks Claude, once for the same decisions. `no` holds the lines you turned down. */
  suggestTaste: (no: string[]) => invoke<{ lines: Suggested[] }>('suggest_taste', { no }),
};
