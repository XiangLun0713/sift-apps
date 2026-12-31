import type { Part } from '../fake';

export const drafting: Part = () => ({
  draft_review: () => ({ comments: [], dropped: [], unread: [] }),
  recheck: (a) => ({
    verdicts: (a.comments as unknown[]).map((_, i) => ({ number: i + 1, holds: true, why: '', line: 0 })),
  }),
  stop_draft: () => null,
  learn: () => null,
  learn_from_past: () => 3,
  open_tone: () => null,
});
