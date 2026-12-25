import type { Part } from '../fake';

export const questions: Part = () => ({
  questions: () => ({ questions: [], told: true, lost: 0, unread: [] }),
});
