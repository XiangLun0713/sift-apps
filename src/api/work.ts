import { invoke } from '@tauri-apps/api/core';
import type { Draft } from '../talk';
import type { PrRef } from './ref';

/** What you decided on a review. `note` is the comment it was about. */
export type Mark = {
  what: 'approve' | 'keep' | 'drop' | 'edit';
  note: { path: string | null; was: string; text: string } | null;
};

/** Your drafts by PR, and the PRs whose draft could not be read. */
export type StoredDrafts = { drafts: Record<string, Draft>; unreadable: string[] };

/** Your own work, which stays on this Mac. */
export const work = {
  drafts: () => invoke<StoredDrafts>('drafts'),
  saveDraft: (pr: PrRef, draft: Draft | null) => invoke<void>('save_draft', { pr, draft }),
  bringDrafts: (old: Record<string, Draft>) => invoke<void>('bring_drafts', { old }),
  mark: (pr: PrRef, commit: string, marks: Mark[]) => invoke<void>('mark', { pr, commit, marks }),
};
