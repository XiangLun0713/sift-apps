import type { ReactNode } from 'react';
import type { KeyId } from '../keys';
import type { View } from '../List';

/** A row a feature adds to the list. Selecting it fills the brief and the code, as a PR does. */
export type ListRow = {
  id: string;
  title: string;
  /** Under the title, on the left and on the right. */
  note?: string;
  value?: string;
  /** In front of the title, where a PR shows its risk. */
  mark?: ReactNode;
  brief(): ReactNode;
  /** The buttons under the brief. */
  actions?(): ReactNode;
  code?(): ReactNode;
};
/** A group under the PRs. One without rows is not shown. It stands with the PRs to review unless `view` says otherwise. */
export type ListGroup = { id: string; name: string; view?: View; rows: ListRow[] };
/** How a section stands on this PR. Nothing means that it has something to show, or that nobody knows. */
export type SectionState = 'empty' | 'loading' | 'failed';
/** A folded part of the brief of a PR or a stack, which can also be a panel in a place of its own. `body` runs only while it shows. */
export type Section = {
  id: string;
  title: string;
  count?: ReactNode;
  state?: SectionState;
  /** What its panel is called, when the title is about one PR. */
  name?: string;
  /** Where it leads. It is then one line, with nothing to unfold or to move. */
  go?(): void;
  /** It keeps its place in the brief, with nothing to move or to turn off. */
  fixed?: boolean;
  /** Its body scrolls by itself, up to its own edges. */
  fill?: boolean;
  /** You are writing in it, so it shows also when you turned it off. */
  keep?: boolean;
  /** Puts the keyboard in it, when that takes more than a focus on this page. */
  enter?(): void;
  body?(): ReactNode;
};
/** Something that is still being tried. It is off until you turn it on, and its switch stands on the page Beta features. */
export type Beta = {
  name: string;
  note: string;
  also: string;
  on: boolean;
  turn(on: boolean): void;
  /** For who wants to know more first: sketches of how it looks, and a few facts, each with its key when it has one. */
  more: { draws: { name: string; draw: ReactNode }[]; points: [text: string, key?: KeyId][] };
};
/** What a review needs, and everything else behind one door. */
export const PAGE_GROUPS = ['For your reviews', 'Extras'] as const;
/** A page of settings, in the same three columns: the names in the list, then `brief` and `code`. */
export type Page = {
  id: string;
  name: string;
  group: (typeof PAGE_GROUPS)[number];
  /** Its place in the group. Without one it comes last. */
  at?: number;
  /** What it is for, in a few words. One of the extras needs this, because its door says it. */
  about?: string;
  /** The settings on it that ⌘K finds by name, each with other words for it. The name is that of its `Row`. */
  finds?: [name: string, also?: string][];
  brief(): ReactNode;
  code?(): ReactNode;
};
/** In the order they stand in the list. */
export const inOrder = <P extends Pick<Page, 'group' | 'at'>>(pages: P[]) =>
  PAGE_GROUPS.flatMap((g) =>
    pages.filter((p) => p.group === g).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || 0),
  );

/** What is selected when it is not a PR or a stack. Two features may use the same name, so theirs is in front. */
export const rowOf = (feature: string, id: string) => `row:${feature}/${id}`;
export const pageOf = (feature: string, id: string) => `page:${feature}/${id}`;
export const isRow = (selected: string | null) => !!selected?.startsWith('row:');
export const isPage = (selected: string | null) => !!selected?.startsWith('page:');
