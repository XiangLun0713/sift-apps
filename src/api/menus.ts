import { invoke } from '@tauri-apps/api/core';
import type { Line } from '../menus/model';

/** Rust draws these with macOS. What is picked comes back as the event `menu`. */
export const menus = {
  /** The menus at the top of the screen, and the PRs that wait, for the icon there and in the Dock. */
  drawMenus: (bar: { name: string; lines: Line[] }[], waiting: Line[]) => invoke<void>('draw_menus', { bar, waiting }),
  /** A menu under the pointer. Answers once it is closed. */
  popMenu: (lines: Line[]) => invoke<void>('pop_menu', { lines }),
};
