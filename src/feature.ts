import type { ComponentType, ReactNode } from 'react';
import type { Sift } from './app/useSift';
import type { KeyId } from './keys';
import type { Command } from './Palette';
import type { Beta, ListGroup, ListRow, Page, Section } from './shell/slots';

/** A part that does not apply now is left out. */
type Some<T> = (T | false | undefined)[];

/** What the other features show now. Only something that lists them, such as a menu, needs it. */
export type Seen = { actions(): Command[]; sections: Section[] };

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
  actions?(sift: Sift, own: Own): Some<Command>;
  /** Groups of its own in the list, under the PRs. */
  groups?(sift: Sift, own: Own): Some<ListGroup>;
  /** What shows for the stack you picked in the list, in place of its map. */
  stack?(sift: Sift, own: Own): ListRow | false;
  /** Folded sections in the brief. Asked for each PR and each stack, so look at `sift.rows` first. */
  sections?(sift: Sift, own: Own): Some<Section>;
  /** Its buttons in the strip at the foot of the list. */
  strip?(sift: Sift, own: Own): ReactNode;
  /** What it only tries out. The switch is on the page Beta features, and nowhere else. */
  betas?(sift: Sift, own: Own): Beta[];
  /** Its pages of settings. `sift.moves.openPage(pageOf(feature, page))` goes to one. `betas` are those of every feature. */
  pages?(sift: Sift, own: Own, betas: Beta[]): Some<Page>;
  /** Something of its own that is always drawn, over the columns or inside one. Nothing else may depend on it. */
  over?(sift: Sift, own: Own, seen: Seen): ReactNode;
  /** A sheet over the window, open while the panel is `sheetOf(id)`. */
  Sheet?: ComponentType<{ sift: Sift; own: Own; onClose(): void }>;
};
/** Keeps the types of a feature right while it is written. */
export const feature = <Own>(f: Feature<Own>) => f as Feature;
export const sheetOf = (id: string) => `feature:${id}` as const;
