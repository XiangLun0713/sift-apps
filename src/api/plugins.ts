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
export type Said = { parts: Part[] } | { problem: string };
/** One answer for each PR. Null stands for one whose turn did not come, because the others took too long. */
export type Round = (Said | null)[];
/** A PR as the window shows it. Rust adds the changed lines, which it has already, and that is all a plugin gets. */
export type Asked = PrRef & { commit: string; title: string; by: string; risk: string | null };

/** Plugins only read. None of these can be called by one. */
export const plugins = {
  plugins: () => invoke<{ yours: Plugin[]; examples: Plugin[] }>('plugins'),
  /** `was` is the code you started from, or null for a new plugin. */
  savePlugin: (name: string, code: string, was: string | null) => invoke<void>('save_plugin', { name, code, was }),
  removePlugin: (name: string) => invoke<void>('remove_plugin', { name }),
  /** `keep` is false for code you are still writing. */
  runPlugin: (pr: Asked, code: string, keep: boolean) => invoke<Part[]>('run_plugin', { pr, code, keep }),
  runPluginOnAll: (prs: Asked[], code: string) => invoke<Round>('run_plugin_on_all', { prs, code }),
  openPlugins: () => invoke<void>('open_plugins'),
};
