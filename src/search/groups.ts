import { by } from '../ai/services';
import type { Command } from '../Palette';

/** The word on a command, and the heading it gives in ⌘K. In the order they stand there. */
const TITLES = { act: 'Actions', go: 'Go to', panel: 'Panels', setting: 'Settings' };
export type Group = keyof typeof TITLES;
/** Rows under one heading, or above all of them. */
export type Part = { title: string | null; rows: Command[] };

type Found = {
  /** Only while nothing is typed. */
  recent: Command[];
  first: Command[];
  prs: Command[];
  commands: Command[];
  lines: Command[];
  asks: Command[];
  far: Command[];
};
/** What was found, under its headings. GitHub answers last, so it stands last and nothing moves. */
export function inGroups({ recent, first, prs, commands, lines, asks, far }: Found): Part[] {
  const parts: Part[] = [
    { title: 'Recent', rows: recent },
    { title: null, rows: first },
    { title: 'Pull requests', rows: prs },
    ...(Object.keys(TITLES) as Group[]).map((g) => ({
      title: TITLES[g],
      rows: commands.filter((c) => (c.group ?? 'act') === g),
    })),
    { title: 'In the code', rows: lines },
    // Below what is here already, so ⏎ never asks Claude in place of opening something.
    { title: `With ${by('search')}`, rows: asks },
    { title: 'On GitHub', rows: far },
  ];
  return parts.filter((p) => p.rows.length);
}

/** The first row of the next group, or of the one before, round and round. */
export function hopGroup(parts: Part[], at: number, by: 1 | -1): number {
  let n = 0;
  const starts = parts.map(({ rows }) => {
    n += rows.length;
    return n - rows.length;
  });
  const now = starts.findLastIndex((s) => s <= at);
  return starts.at((now + by) % starts.length) ?? 0;
}
