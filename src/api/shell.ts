import { Channel, invoke } from '@tauri-apps/api/core';

/** Where a shell starts. The folder is written for people, and nothing takes it back. */
export type ShellPlace = { folder: string; branch: string };
/** The PR you are on. `n` goes up with each, so that a click never counts for another one. */
export type Here = {
  n: number;
  repo: string;
  number: number;
  /** Who wrote it, when it is not you. */
  author: string | null;
  /** Whether Sift knows that. */
  known: boolean;
  /** Your own copy of the repository. Null while Sift looks for it. */
  yours: ShellPlace | null;
  /** The folder that has the branch of the PR, when it is another one. */
  own: ShellPlace | null;
  problem: string | null;
};
export type Look = { dark: boolean; code: number; text: number };
export type ShellNews =
  | { kind: 'now'; shows: boolean; look: Look; here: Here | null }
  | { kind: 'ended'; id: number }
  /** A line for you to run, in the folder of the PR `n` or in its own one. */
  | { kind: 'type'; n: number; own: boolean; text: string };
/** `author` is who wrote the code in the folder, when it has the branch of a PR that is not yours. `known` is whether Sift knows that. */
export type Started = ShellPlace & { id: number; repo: string; author: string | null; known: boolean };
export type Pass = 'back' | 'search' | 'settings' | 'fold';
type Size = { cols: number; rows: number };

const to = <T>(hear: (said: T) => void) => {
  const out = new Channel<T>();
  out.onmessage = hear;
  return out;
};

/**
 * The shells. Only the page in `terminal/` may use this: Rust refuses each of these to every other window, the main
 * one too. So it is not part of `api`.
 */
export const shell = {
  hear: (hear: (news: ShellNews) => void) => invoke<void>('terminal_hear', { out: to(hear) }),
  /** Looks for the folder again. */
  look: () => invoke<void>('terminal_look'),
  start: (n: number, own: boolean, size: Size, show: (part: ArrayBuffer) => void) =>
    invoke<Started>('terminal_start', { n, own, size, out: to(show) }),
  write: (id: number, text: string) => invoke<void>('terminal_write', { id, text }),
  resize: (id: number, size: Size) => invoke<void>('terminal_size', { id, size }),
  took: (id: number, bytes: number) => invoke<void>('terminal_took', { id, bytes }),
  branch: (id: number) => invoke<string>('terminal_branch', { id }),
  /** What runs in it now, beside the shell itself. */
  runs: (id: number) => invoke<string[]>('terminal_runs', { id }),
  /** What still runs in it, which then goes on. Empty once it has ended. */
  end: (id: number, sure: boolean) => invoke<string[]>('terminal_end', { id, sure }),
  pass: (what: Pass) => invoke<void>('terminal_pass', { what }),
};
