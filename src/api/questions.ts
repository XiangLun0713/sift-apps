import { invoke } from '@tauri-apps/api/core';
import type { RawPr } from '../model';

/** A line the author said they are not sure about, in their own words. */
export type Unsure = { path: string; line: number; say: string };
/** `line` is always a line the diff shows. `unsure` is there when the author had doubts about it too. */
export type Question = {
  path: string;
  line: number;
  lines: number;
  question: string;
  why: string;
  comment: string;
  unsure?: string;
};
/** `told` is false when Claude has not read this code, so no questions then does not mean nothing to ask. `lost` counts those that pointed at no real line. */
export type Questions = {
  questions: Question[];
  told: boolean;
  lost: number;
  unread: { path: string; why: 'text' | 'long' }[];
};

/** The questions a review is made of. */
export const questions = {
  questions: (pr: RawPr, own: boolean, unsure: Unsure[], how: 'never' | 'once' | 'again') =>
    invoke<Questions>('questions', { pr, own, unsure, how }),
};
