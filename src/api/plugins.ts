import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** One file in the plugins folder. `problem` says why it cannot be used. */
export type Plugin = { name: string; code: string; problem: string | null };
/** What a plugin gave back, already checked by Rust. All of it is plain text and numbers. */
export type Part =
  | { big: string; label: string }
  | { list: string[]; more: number }
  | { bars: [name: string, size: number][]; more: number }
  | { text: string };
/** All that a plugin gets to know about a PR. */
export type Seen = {
  id: number;
  repo: string;
  title: string;
  by: string;
  risk: string | null;
  files: { path: string; added: string[]; removed: string[] }[];
};

/** Plugins only read. None of these can be called by one. */
export const plugins = {
  plugins: () => invoke<{ yours: Plugin[]; examples: Plugin[] }>('plugins'),
  /** `was` is the code you started from, or null for a new plugin. */
  savePlugin: (name: string, code: string, was: string | null) => invoke<void>('save_plugin', { name, code, was }),
  removePlugin: (name: string) => invoke<void>('remove_plugin', { name }),
  runPlugin: (pr: PrRef, code: string, seen: Seen) => invoke<Part[]>('run_plugin', { pr, code, seen }),
  openPlugins: () => invoke<void>('open_plugins'),
};
