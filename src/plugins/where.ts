import { known } from '../allowed/repos';
import type { Pr } from '../model';

/** Whether a plugin that is on works in the repository of this PR. Elsewhere it shows nothing and does not run. */
export const worksOn = ({ only }: { only?: string[] }, { raw: { repository } }: Pr) =>
  !only || !!known(only, `${repository.owner.login}/${repository.name}`);
