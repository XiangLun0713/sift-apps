import { invoke } from '@tauri-apps/api/core';
import type { ChangedFile, RawPr } from '../model';
import type { RawBrief, RawCheck, StackSaid } from '../reading';
import type { PrRef } from './ref';

export type Commit = { oid: string; title: string; body: string; who: string; at: string; merge: boolean; ci: string };
export type Left = { said: { items: { kind: string; what: string }[] } };

/** Reading a PR. */
export const reading = {
  brief: (pr: RawPr, own: boolean) => invoke<RawBrief>('brief', { pr, own }),
  secondRead: (pr: RawPr) => invoke<RawCheck>('second_read', { pr }),
  left: (pr: RawPr, how: 'never' | 'once' | 'again') => invoke<Left | null>('left', { pr, how }),
  stackBrief: (text: string) => invoke<{ said: StackSaid }>('stack_brief', { text }),
  commits: (pr: PrRef) => invoke<Commit[]>('commits', { pr }),
  commitFiles: (pr: PrRef, oid: string) => invoke<ChangedFile[]>('commit_files', { pr, oid }),
  viewed: (pr: PrRef) => invoke<{ id: string; paths: string[] }>('viewed', { pr }),
  setViewed: (pr: PrRef, id: string, path: string, on: boolean) => invoke<void>('set_viewed', { pr, id, path, on }),
};
