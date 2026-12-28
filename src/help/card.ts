import type { KeyId } from '../keys';

export const GROUPS = ['Start', 'Review', 'Your PRs', 'Make it yours', 'Connect'] as const;
/** One thing you can do in Sift. Written in `guide/`, and brought to `cards.json` by `bun run guide`. */
export type Card = {
  id: string;
  title: string;
  group: (typeof GROUPS)[number];
  /** Where the app can take you: a part of Sift, `page:` with a page of settings, `find:` with an action in ⌘K, or `none`. */
  place: string;
  /** The first is the one that does it. */
  keys: KeyId[];
  /** Other cards that help first. */
  needs: string[];
  /** What else people type to find it. Only what the title and the text do not say. */
  words: string[];
  /** When you want this. Here and in the steps, `[approve]` stands for the key that the user has for it. */
  when: string;
  steps: string[];
};
