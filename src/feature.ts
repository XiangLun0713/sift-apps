import type { ComponentType } from 'react';
import type { Sift } from './app/useSift';
import type { KeyId } from './keys';
import type { Command } from './Palette';

/**
 * A part of Sift that lives in a folder of its own. It can read and do everything the main screen can through `sift`.
 * `own` is whatever its `use` returned. A key also needs its line in `src/keys.ts`.
 */
export type Feature<Own = unknown> = {
  id: string;
  /** Its own state. A hook, so it may use other hooks. */
  use?(sift: Sift): Own;
  /** What its keys do. */
  keys?(sift: Sift, own: Own): Partial<Record<KeyId, (e: KeyboardEvent) => void>>;
  /** Its actions in ⌘K. One that cannot do anything now is left out. */
  actions?(sift: Sift, own: Own): (Command | false | undefined)[];
  /** A sheet over the window, open while the panel is `sheetOf(id)`. */
  Sheet?: ComponentType<{ sift: Sift; own: Own; onClose(): void }>;
};
/** Keeps the types of a feature right while it is written. */
export const feature = <Own>(f: Feature<Own>) => f as Feature;
export const sheetOf = (id: string) => `feature:${id}` as const;
