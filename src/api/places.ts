import { invoke } from '@tauri-apps/api/core';

/** Your own copies of the repositories you allow, as they are on this Mac now. */
export type Copies = {
  /** How many of your repositories each folder holds, in the order of the settings. Null when it cannot be read. */
  folders: (number | null)[];
  /** Whether each folder holds more than Sift looks through, so that a copy can be missing. */
  full: boolean[];
  /** Where each was found, by `owner/name` in small letters. */
  repos: Record<string, string[]>;
  /** Those whose chosen folder is not a copy of them, written the same way. */
  wrong: string[];
};

export const places = { copies: () => invoke<Copies>('copies') };
