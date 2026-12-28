import { invoke } from '@tauri-apps/api/core';

/** The marketplace as it lies in Sift's own repository. All of it is text by other people. */
export type Market = {
  items: { kind: string; folder: string; files: Record<string, string> }[];
  /** When it was read, in seconds. */
  at: number;
  /** Why this is an older answer. */
  problem: string | null;
};

export const market = {
  /** With `ask` it asks GitHub. Without, it gives what was kept, or null. */
  market: (ask: boolean) => invoke<Market | null>('market', { ask }),
};
