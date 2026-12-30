import type { Copies } from '../api';
import type { Config } from '../config';
import { pageOf } from '../shell/slots';

export const ID = 'places';
export const PLACES_PAGE = pageOf(ID, 'folders');
export const WHERE = 'Where your projects are';

/** Every folder Sift looks in. The first has a field of its own in the settings, because it was once the only one. */
export const foldersOf = ({ code, folders }: Config) => [code, ...folders].filter(Boolean);
export function withFolders(config: Config, all: string[]): Config {
  const [code = '', ...folders] = [...new Set(all.map((f) => f.trim()).filter(Boolean))];
  return { ...config, code, folders };
}

/** A folder can be named so that it reads as another one. What you cannot see is written out. */
export const seen = (folder: string) =>
  folder.replace(
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    (c) => `[U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`,
  );

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const chosenFor = ({ copies }: Config, repo: string) =>
  Object.entries(copies).find(([name]) => same(name, repo))?.[1] ?? '';
/** An empty folder gives the choice back to Sift. */
export function choose(config: Config, repo: string, folder: string): Config {
  const others = Object.entries(config.copies).filter(([name]) => !same(name, repo));
  return { ...config, copies: Object.fromEntries(folder ? [...others, [repo, folder]] : others) };
}

export type Known = {
  repo: string;
  at: string[];
  chosen: string;
  /** Whether Sift found one, and can be sure that there is no other. */
  alone: boolean;
  is: 'fine' | 'none' | 'several' | 'unsure' | 'wrong';
};
/** Each repository you allow, with those first that Sift cannot place without you. */
export function knownOf(config: Config, { repos, wrong, full }: Copies): Known[] {
  const names = config.repos ?? Object.keys(repos);
  const all = names.map((repo): Known => {
    const at = repos[repo.toLowerCase()] ?? [];
    const chosen = chosenFor(config, repo);
    const alone = at.length === 1 && !full.some(Boolean);
    const is = chosen
      ? wrong.includes(repo.toLowerCase())
        ? 'wrong'
        : 'fine'
      : alone
        ? 'fine'
        : at.length > 1
          ? 'several'
          : at.length
            ? 'unsure'
            : 'none';
    return { repo, at, chosen, alone, is };
  });
  const order = ['wrong', 'several', 'unsure', 'none', 'fine'];
  return all.sort((a, b) => order.indexOf(a.is) - order.indexOf(b.is) || a.repo.localeCompare(b.repo));
}
/** Whether work on this repository waits until you say where it is. */
export const isLost = (config: Config, copies: Copies, repo: string) =>
  knownOf({ ...config, repos: [repo] }, copies)[0]!.is !== 'fine';
