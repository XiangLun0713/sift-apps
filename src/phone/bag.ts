import type { PrRef } from '../api/ref';

/** What the phone holds, also without a signal: only what the questions need, never the whole diff. */
export type CodeLine = { type: ' ' | '+' | '-'; n: number; text: string };
export type PackedQuestion = {
  /** What an answer calls it. */
  name: string;
  path: string;
  line: number;
  question: string;
  why: string;
  /** What asking would put in your review. Without it you write the words. */
  comment: string;
  /** What the author said about it, if they had doubts too. */
  unsure?: string;
  code: CodeLine[];
};
export type PackedPr = {
  pr: PrRef;
  key: string;
  commit: string;
  title: string;
  author: string;
  risk: 'low' | 'medium' | 'high' | null;
  minutes: number;
  summary: string;
  /** Only those that are still open. */
  questions: PackedQuestion[];
};
/** A PR of which you answered every question, for the watch. With `stays` it has to be approved on the Mac, and why. */
export type ReadPr = {
  pr: PrRef;
  key: string;
  commit: string;
  title: string;
  author: string;
  risk: 'low' | 'medium' | 'high' | 'unknown';
  checks: 'passing' | 'failing' | 'running';
  stays?: string;
};
/** `at` is in seconds. `more` counts the PRs to review that have no questions. */
export type Bag = { at: number; prs: PackedPr[]; more: number; read: ReadPr[] };
