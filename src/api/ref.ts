import type { RawPr } from '../model';

export type PrRef = { owner: string; repo: string; number: number };
export const refOf = (r: RawPr): PrRef => ({
  owner: r.repository.owner.login,
  repo: r.repository.name,
  number: r.number,
});
