import { refFrom } from '../api';
import { called, type Pr } from '../model';
import type { Command } from '../Palette';
import { findCode, type Spot } from './code';
import { allows, holds, type Query } from './filters';
import type { Named } from './recent';

/** A PR in your lists, and how to go to it or to a line in it. */
export type Here = {
  pr: Pr;
  /** Your own service reviewed the present version. */
  said?: boolean;
  go(spot?: Spot): void;
};
const MOST = 30;
const named = ({ key, title, author }: Pr): Named => ({ ...refFrom(key), title, author });

/** The PRs in your lists that fit, and the lines of code in them. `shown` holds the keys of the first. */
export function look(all: Here[], q: Query): { prs: Command[]; lines: Command[]; shown: Set<string> } {
  const want = q.text.toLowerCase();
  if (!want && !q.narrow) return { prs: [], lines: [], shown: new Set() };
  const allowed = all.filter((h) => allows(q, h.pr, h.said));
  const ref = want.replace(/\s+/g, '');
  /** Typed as its number, on its own or with the repository. */
  const exact = ({ pr }: Here) =>
    [pr.key, `${pr.repo}#${pr.n}`, `#${pr.n}`, `${pr.n}`].some((n) => n.toLowerCase() === ref);
  const prs = allowed
    .filter((h) => exact(h) || holds(`${h.pr.title} ${called(h.pr.key)} · ${h.pr.author} ${h.pr.key}`, want))
    .sort((a, b) => Number(exact(b)) - Number(exact(a)))
    .slice(0, MOST);
  const goes = new Map(allowed.map((h) => [h.pr, h.go]));
  return {
    shown: new Set(prs.map((h) => h.pr.key.toLowerCase())),
    prs: prs.map(({ pr, go }) => ({
      id: pr.key,
      name: pr.title,
      note: `${called(pr.key)} · ${pr.author}`,
      risk: pr.risk,
      pr: named(pr),
      run: () => go(),
    })),
    lines: findCode([...goes.keys()], q).map(({ pr, line, words, text, more }) => ({
      id: `${pr.key}/${line.path}/${line.side}${line.n}`,
      name: text,
      code: true,
      pr: named(pr),
      note: `${called(pr.key)} · ${line.path.slice(line.path.lastIndexOf('/') + 1)}, ${line.side === 'old' ? 'removed ' : ''}line ${line.n}${more ? `, ${more} more` : ''}`,
      run: () => goes.get(pr)!({ line, words }),
    })),
  };
}
