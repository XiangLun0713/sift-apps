import { invoke } from '@tauri-apps/api/core';

type Yours = { repos: string[]; more: boolean };
/** The repositories there are to choose from. */
export const repos = {
  /** Those you can reach, as `owner/name`. `more` says that there were too many to name them all. */
  yourRepos: () => invoke<Yours>('your_repos'),
  /** Those that GitHub named last time, without asking it again. Null before the first time. */
  knownRepos: () => invoke<Yours | null>('known_repos'),
  /** The name as GitHub writes it. Fails with the reason when you cannot reach it. */
  lookUpRepo: (name: string) => invoke<string>('look_up_repo', { name }),
};
