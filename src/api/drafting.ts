import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';
import type { RawAgain, RawDraft } from '../review';

/** Reviews that Claude drafts. */
export const drafting = {
  draftReview: (pr: RawPr) => invoke<RawDraft>('draft_review', { pr }),
  recheck: (pr: RawPr, comments: { path: string; line: number; text: string }[]) =>
    invoke<RawAgain>('recheck', { pr, comments }),
  learn: (lessons: string[]) => invoke<void>('learn', { lessons }),
  learnFromPast: () => invoke<number>('learn_from_past'),
  openTone: () => invoke<void>('open_tone'),
};
