import { type Asked, refOf } from '../api';
import type { Pr } from '../model';

/** What Sift needs to run a plugin on this PR. The same words mean the same answer. */
export const askedOf = (pr: Pr): Asked => ({
  ...refOf(pr.raw),
  commit: pr.raw.headRefOid,
  title: pr.title,
  by: pr.author,
  risk: pr.risk,
});
/** Files that changed, but whose lines GitHub left out. A plugin cannot know that it missed them. */
export const unseen = (pr: Pr) => (pr.files ?? []).filter((f) => !f.patch && f.add + f.del > 0).length;
