import { invoke } from '@tauri-apps/api/core';
import type { ServiceId } from '../ai/services';
import type { Person } from '../mention';
import type { ChangedFile, RawPr } from '../model';
import type { RawBrief, RawCheck } from '../reading';
import type { PrRef } from './ref';

export type Queue = {
  /** `agents` holds what a bot opened for you. A queue from before Sift looked for them has none. */
  queue: { me: string; asked: RawPr[]; mine: RawPr[]; agents?: RawPr[]; failed: string[] } | null;
  /** Who read them. For a moment after a swap that is still the one before. */
  by: ServiceId | null;
  briefs: Record<string, RawBrief>;
  checks: Record<string, RawCheck>;
};
export type FoundPr = PrRef & { title: string; author: string; state: 'open' | 'draft' | 'merged' | 'closed' };

/** The lists, and what is known of each PR in them. */
export const queue = {
  queue: () => invoke<Queue>('queue'),
  one: (pr: PrRef) => invoke<RawPr | null>('one', { pr }),
  find: (text: string) => invoke<FoundPr[]>('find_prs', { text }),
  people: () => invoke<Person[]>('people'),
  knownDescription: (pr: PrRef) => invoke<string | null>('known_description', { pr }),
  description: (pr: PrRef) => invoke<string>('description', { pr }),
  files: (pr: RawPr) => invoke<ChangedFile[]>('files', { pr }),
  filesAt: (pr: RawPr, oid: string) => invoke<ChangedFile[]>('files_at', { pr, oid }),
  fileText: (pr: RawPr, path: string) => invoke<string>('file_text', { pr, path }),
};
