import { invoke } from '@tauri-apps/api/core';
import type { Spot } from '../links/address';
import type { PrRef } from './ref';

/** Where Sift shows what a link points at. */
export type LinkPlace =
  | { kind: 'thread'; id: string; path: string; line: number | null }
  | { kind: 'remark'; id: string }
  | { kind: 'file'; path: string; line: number | null; side: 'LEFT' | 'RIGHT' };

/** Links to a comment or a file. Null when it is not there any more. */
export const links = {
  linkPlace: (pr: PrRef, spot: Spot, paths: string[]) => invoke<LinkPlace | null>('link_place', { pr, spot, paths }),
  /** Whether macOS gives web links to Sift. */
  takesLinks: () => invoke<boolean>('takes_links'),
  /** macOS asks too, so this can take as long as you do. */
  takeLinks: (on: boolean) => invoke<void>('take_links', { on }),
};
