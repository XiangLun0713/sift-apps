import { useSyncExternalStore } from 'react';
import type { Pr } from '../model';
import { subscribe, wordsOn } from '../plugins/live';
import type { Query } from './filters';
import type { Here } from './results';

/** `no tests`, `no-tests` and `"no tests"` are the same tag. */
const plain = (tag: string) =>
  tag
    .toLowerCase()
    .replace(/["\s_-]+/g, ' ')
    .trim();
/** Whether a plugin put a word on the row of this PR that starts with this. */
export const hasTag = (pr: Pr, tag: string) => {
  const want = plain(tag);
  return !!want && wordsOn(pr).some((w) => plain(w).startsWith(want));
};

/** Changes when other PRs have the tags you look for, because a plugin can answer late. */
export const useTagged = (all: Here[], { tag }: Query) =>
  useSyncExternalStore(subscribe, () =>
    tag.length ? all.flatMap(({ pr }) => (tag.some((t) => hasTag(pr, t)) ? pr.key : [])).join() : '',
  );
