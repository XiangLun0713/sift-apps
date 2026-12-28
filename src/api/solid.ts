import { invoke } from '@tauri-apps/api/core';

/** What macOS asks of how Sift looks. */
export const solid = {
  /** True when you asked macOS for less transparency or for more contrast. */
  wantsSolid: () => invoke<boolean>('wants_solid'),
};
