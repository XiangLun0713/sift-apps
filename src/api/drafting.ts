import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';
import type { RawAgain, RawDraft } from '../review';

/** Reviews that Claude drafts. */
export const drafting = {
  /** `run` names this one time, for its steps and to stop it. */
  draftReview: (pr: RawPr, run: string) => invoke<RawDraft>('draft_review', { pr, run }),
  recheck: (pr: RawPr, run: string, comments: { path: string; line: number; text: string }[]) =>
    invoke<RawAgain>('recheck', { pr, run, comments }),
  /** Ends that draft or recheck. */
  stopDraft: (pr: RawPr, run: string) => invoke<void>('stop_draft', { pr, run }),
  learn: (lessons: string[]) => invoke<void>('learn', { lessons }),
  learnFromPast: () => invoke<number>('learn_from_past'),
  openTone: () => invoke<void>('open_tone'),
};
