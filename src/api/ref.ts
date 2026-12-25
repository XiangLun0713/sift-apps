import type { RawPr } from '../model';

export type PrRef = { owner: string; repo: string; number: number };
export const refOf = (r: RawPr): PrRef => ({
  owner: r.repository.owner.login,
  repo: r.repository.name,
  number: r.number,
});
/** The other way round from `keyOf`. */
export function refFrom(key: string): PrRef {
  const [, owner, repo, number] = /^([^/]+)\/([^#]+)#(\d+)$/.exec(key) ?? [];
  if (!owner || !repo) throw new Error(`“${key}” does not name a PR`);
  return { owner, repo, number: Number(number) };
}
