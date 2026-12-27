import type { PrRef } from '../api';
import type { Config } from '../config';

/** Sift shows PRs of the owners you chose, and refuses the rest. GitHub's names ignore case. */
export const owned = ({ owners }: Pick<Config, 'owners'>, { owner }: PrRef) =>
  owners.some((o) => o.toLowerCase() === owner.toLowerCase());
