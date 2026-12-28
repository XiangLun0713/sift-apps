import { type Asked, refOf } from '../api';
import { nameOf, type Pr } from '../model';

/** What Sift needs to run a plugin on this PR. The same words mean the same answer. */
export const askedOf = (pr: Pr): Asked => ({
  ...refOf(pr.raw),
  commit: pr.raw.headRefOid,
  title: pr.title,
  by: pr.author,
  risk: pr.risk,
});
/** The PR and all that a plugin can see of it, in one name. */
export const versionOf = (pr: Pr) => {
  const { owner, repo, number, ...rest } = askedOf(pr);
  return JSON.stringify([nameOf(owner, repo, number), ...Object.values(rest)]);
};
/** A refresh makes every PR anew, also when nothing in it changed. */
export const sameVersion = (a: Pr, b: Pr) => a === b || versionOf(a) === versionOf(b);
/** Files that changed, but whose lines GitHub left out. A plugin is told the same, as `linesMissing`. */
export const unseen = (pr: Pr) => (pr.files ?? []).filter((f) => !f.patch && f.add + f.del > 0).length;
