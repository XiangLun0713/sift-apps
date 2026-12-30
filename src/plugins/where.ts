import type { Pr } from '../model';
import { type Works, worksIn } from '../shell/lists';

/** Whether a plugin works in the repository of this PR. Elsewhere it shows nothing and does not run. */
export const worksOn = (works: Works, { raw: { repository } }: Pr) =>
  worksIn(works, `${repository.owner.login}/${repository.name}`);
