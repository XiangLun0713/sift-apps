import type { PrRef } from '../api';
import type { Config } from '../config';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/**
 * Sift shows PRs of the repositories you allow, and refuses the rest. Before you were asked for them, those of your
 * owners count. GitHub's names ignore case.
 */
export const owned = ({ owners, repos }: Pick<Config, 'owners' | 'repos'>, { owner, repo }: PrRef) =>
  repos ? repos.some((r) => same(r, `${owner}/${repo}`)) : owners.some((o) => same(o, owner));
