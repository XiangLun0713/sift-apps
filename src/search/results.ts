import { called, type Pr } from '../model';
import type { Command } from '../Palette';
import { findCode, type Spot } from './code';
import { allows, holds, type Query } from './filters';

/** A PR in your lists, and how to go to it or to a line in it. */
export type Here = { pr: Pr; go(spot?: Spot): void };
const MOST = 30;

/** The PRs in your lists that fit, and the lines of code in them. `shown` holds the keys of the first. */
export function look(all: Here[], q: Query): { prs: Command[]; lines: Command[]; shown: Set<string> } {
  const want = q.text.toLowerCase();
  if (!want && !q.narrow) return { prs: [], lines: [], shown: new Set() };
  const allowed = all.filter((h) => allows(q, h.pr));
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
      run: () => go(),
    })),
    lines: findCode([...goes.keys()], q).map((h) => ({
      id: `${h.pr.key}/${h.path}/${h.side}${h.line}`,
      name: h.text,
      code: true,
      note: `${called(h.pr.key)} · ${h.path.slice(h.path.lastIndexOf('/') + 1)}, ${h.side === 'LEFT' ? 'removed ' : ''}line ${h.line}${h.more ? `, ${h.more} more` : ''}`,
      run: () => goes.get(h.pr)!({ path: h.path, line: h.line, side: h.side }),
    })),
  };
}
