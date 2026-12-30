import { invoke } from '@tauri-apps/api/core';
import type { ServiceId } from '../ai/services';

/** What Sift needs, as it is on this Mac. A program that was not found or did not answer has no version. */
export type Found = {
  macos: string | null;
  processor: string;
  gh: string | null;
  git: string | null;
  /** The AI services you connected. */
  ai: { id: ServiceId; version: string | null }[];
  /** Whether what Sift remembers can be read. */
  remembers: boolean;
  /** Free on the disk, in bytes. */
  free: number | null;
};
/** Where something went wrong in Sift. What was said about it is not kept, because it can name your work. */
export type Crash = {
  version: string;
  place: string;
  /** Empty when it was in the code of somebody else. */
  file: string;
  line: number;
  column: number;
  /** Whether Sift ended, or the window went empty. */
  stopped: boolean;
  told: boolean;
};

export const report = {
  checkSift: () => invoke<Found>('check_sift'),
  /** The newest first. Null while reports are off. */
  crashes: () => invoke<Crash[] | null>('crashes'),
  crashesTold: () => invoke<void>('crashes_told'),
  /** Says which screen is open, by its name in the code. */
  standsAt: (place: string) => invoke<void>('stands_at', { place }),
  pageCrashed: (file: string, line: number, column: number, stopped: boolean) =>
    invoke<void>('page_crashed', { file, line, column, stopped }),
};
