import { invoke } from '@tauri-apps/api/core';

/** An AI you let in. `key` is in the command that connects it. Without an owner it is off. */
export type Door = {
  name: string;
  owners: string[];
  /** Whether it gets the diff too. */
  code: boolean;
  key: string;
  /** When it last asked for something, in seconds. */
  seen: number | null;
  kept: number;
  dropped: number;
};
/** A comment that waits for you to keep or drop it. `pr` is written as `keyOf` writes it. */
export type Suggestion = {
  id: number;
  door: string;
  pr: string;
  commit: string;
  path: string;
  line: number;
  quote: string;
  text: string;
  why: string;
};

/** Something an AI wants to do itself, and has stopped for. `exactly` is the command, if there is one. */
export type Permission = { id: number; door: string; what: string; exactly: string; why: string };

/** Other AIs: who may come in, and what they suggested. */
export const doors = {
  doors: () => invoke<{ program: string; all: Door[] }>('doors'),
  saveDoor: (name: string, owners: string[], code: boolean) => invoke<void>('save_door', { name, owners, code }),
  removeDoor: (name: string) => invoke<void>('remove_door', { name }),
  suggestions: () => invoke<Suggestion[]>('suggestions'),
  /** False when it was decided on before. */
  decideSuggestion: (id: number, keep: boolean) => invoke<boolean>('decide_suggestion', { id, keep }),
  permissions: () => invoke<Permission[]>('permissions'),
  /** False when it was no longer waiting. */
  answerPermission: (id: number, yes: boolean) => invoke<boolean>('answer_permission', { id, yes }),
};
