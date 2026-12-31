import { invoke } from '@tauri-apps/api/core';

/** Versions are written as people say them, such as `1.3` or `1.3 beta 2`. */
export type Updates = {
  /** The one you have. */
  version: string;
  by_itself: boolean;
  beta: boolean;
  /** Whether there is a list of betas to choose. */
  has_beta: boolean;
  looking: boolean;
  /** The one that is being loaded. */
  loading: string | null;
  /** How much of it is here, in percent. Null when nobody says how large it is. */
  far: number | null;
  /** The one that is loaded, checked, and waits for a restart. */
  ready: string | null;
  /** The one before, when it is still on this Mac. */
  before: string | null;
  /** The one you went back from. It does not come again by itself. */
  left: string | null;
  problem: string | null;
  /** In seconds, as `next` is, which is null when Sift does not look by itself. */
  looked_at: number | null;
  next: number | null;
  /** Whether Sift can be replaced where it stands. `sealed`: nothing can be written there. `loose`: it is no app at all. */
  place: 'free' | 'locked' | 'sealed' | 'loose';
  folder: string;
};

/** New versions of Sift. Only the two that say so start Sift again. */
export const updates = {
  updates: () => invoke<Updates>('updates'),
  chooseUpdates: (byItself: boolean, beta: boolean) => invoke<void>('choose_updates', { byItself, beta }),
  /** Looks, and loads what it finds. How it goes is in `updates`. */
  lookForUpdate: () => invoke<void>('look_for_update'),
  /** Starts Sift again, as the version that is ready. */
  restartToUpdate: () => invoke<void>('restart_to_update'),
  /** Starts Sift again, as the version before. */
  backAVersion: () => invoke<void>('back_a_version'),
  /** Says that this start went well. Gives the version, when it is another one than last time. */
  cameUp: () => invoke<{ version: string; newer: boolean } | null>('came_up'),
};
