import { invoke } from '@tauri-apps/api/core';

/** Code as it was before a fix. `wrong` has the numbers of the lines that the fix replaced, and is empty when nothing is wrong. */
export type Puzzle = {
  id: string;
  repo: string;
  file: string;
  start: number;
  lines: string[];
  wrong: number[];
  now: string[];
  why: string;
};
/** `folder` is false when you chose none for your checkouts. */
export type Puzzles = {
  folder: boolean;
  looked: { repo: string; fixes: number; puzzles: number }[];
  puzzles: Puzzle[];
};

/** Made on this Mac from your own checkouts of the repositories you allow. Nothing is fetched. */
export const puzzle = {
  puzzles: () => invoke<Puzzles>('puzzles'),
};
