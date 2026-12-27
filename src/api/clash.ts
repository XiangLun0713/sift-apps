import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** Two open PRs that cannot both be merged as they are, and the files they clash in. */
export type Clash = { a: PrRef; b: PrRef; files: string[] };

/** Tried on this Mac with the code of both. GitHub never hears of it. */
export const clash = {
  clashes: () => invoke<Clash[]>('clashes'),
};
