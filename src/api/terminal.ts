import { invoke } from '@tauri-apps/api/core';
import type { PrRef } from './ref';
import type { Look } from './shell';

export type Box = { x: number; y: number; width: number; height: number };

/** All that the main page can say about the terminal. The shells themselves are in `shell.ts`, for another page. */
export const terminal = {
  /** `at` is null without a panel. `shows` is false while something stands over it. */
  standTerminal: (at: Box | null, shows: boolean, look: Look, pr: PrRef | null) =>
    invoke<void>('stand_terminal', { at, shows, look, pr }),
  /** Puts the keyboard there, as soon as its page is open. */
  goToTerminal: () => invoke<void>('go_to_terminal', { on: true }),
  /** No longer, if it is not there yet. */
  stayInSift: () => invoke<void>('go_to_terminal', { on: false }),
};
