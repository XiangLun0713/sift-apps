import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';

/** Where a plugin can add something. */
export type PluginPlace = 'panel' | 'brief' | 'comments' | 'log' | 'list' | 'code';
/** One file in the plugins folder. `problem` says why it cannot be used. */
export type Plugin = { name: string; code: string; fills: PluginPlace[]; problem: string | null };
/** A line in this PR, by its number in the new file. */
export type At = { path: string; line: number };
/** What a plugin gave back, already checked by Rust. All of it is plain text and numbers. */
export type Part = { at?: At } & (
  | { big: string; label: string }
  | { list: string[]; more: number }
  | { bars: [name: string, size: number][]; more: number }
  | { text: string }
);
/** All that one plugin adds to one PR. `problems` says what Sift threw away or cut. */
export type Adds = { fills: PluginPlace[] } & Record<'panel' | 'brief' | 'comments' | 'log', Part[]> & {
    list: string[];
    code: (At & { text: string })[];
    problems: string[];
  };
/** With `gaveUp`, Sift no longer runs it ahead of time, because it took too long on 3 PRs in a row. */
export type Said = { adds: Adds } | { problem: string; gaveUp?: true };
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
  runPlugin: (pr: Asked, code: string, keep: boolean) => invoke<Adds>('run_plugin', { pr, code, keep }),
  runPluginOnAll: (prs: Asked[], code: string) => invoke<Round>('run_plugin_on_all', { prs, code }),
  openPlugins: () => invoke<void>('open_plugins'),
};
