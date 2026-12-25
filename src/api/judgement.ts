import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** A PR whose files Sift still has, at the newest version it saw. */
export type KnownPr = PrRef & { commit: string };

/** What Sift takes from your own decisions. */
export const judgement = {
  pastPrs: () => invoke<KnownPr[]>('past_prs'),
  /** The files as text, or null when they are gone meanwhile. Never asks GitHub. */
  pastFiles: (pr: PrRef, commit: string) => invoke<string | null>('past_files', { pr, commit }),
};
