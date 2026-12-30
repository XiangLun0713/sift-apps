import { invoke } from '@tauri-apps/api/core';

/** The marketplace as it lies in Sift's own repository. All of it is text by other people. */
export type Market = {
  items: { kind: string; folder: string; files: Record<string, string> }[];
  /** When it was read, in seconds. */
  at: number;
  /** Why this is an older answer. */
  problem: string | null;
};

/** Something that must not leave, and its line, counted from 1. The title is 0. */
export type Finding = { line: number; what: string };

export const market = {
  /** With `ask` it asks GitHub. Without, it gives what was kept, or null. */
  market: (ask: boolean) => invoke<Market | null>('market', { ask }),
  /** The picture of a theme that moves, as base64, once it is the one with this SHA-256. */
  marketPicture: (folder: string, sha: string) => invoke<string>('market_picture', { folder, sha }),
  /** `locked` means that your company turned sending in off, so your own switch changes nothing. */
  maySend: () => invoke<{ on: boolean; locked: boolean }>('may_send'),
  lookOver: (title: string, body: string) => invoke<Finding[]>('look_over', { title, body }),
  /** Opens a public issue in Sift's repository and gives its address. Rust looks at the text once more. */
  sendIn: (title: string, body: string) => invoke<string>('send_in', { title, body }),
};
