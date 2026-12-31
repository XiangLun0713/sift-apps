import { by, fixer } from '../ai/services';
import type { Sift } from '../app/useSift';
import type { KeyId } from '../keys';
import type { Command } from '../Palette';
import { copy } from './copy';
import type { Entries, Entry } from './model';

export type Menu = { name: string; lines: Entries };
type More = { as?: string; key?: KeyId; inside?: boolean; instead?(): void };
/** The menus of Sift in the bar at the top of the screen. The same lines are always there, and grey when they can't do anything. */
export function barOf(sift: Sift, all: Command[], undo: () => void): Menu[] {
  const { rows, look, sheet, moves, calm, hold } = sift;
  /**
   * An action of ⌘K, by the names it can have, or by how its name starts when that ends with a space. The first one shows while there is none, and names it for Rust. What can
   * have a key or a menu inside always has it, because a line that changes its kind closes the menu you have open.
   */
  const cmd = (names: string[], { as, key, inside, instead }: More = {}): Entry => {
    const c = all.find((x) => names.some((n) => x.name === n || (n.endsWith(' ') && x.name.startsWith(n))));
    const run = c && !inside ? (instead ?? c.run) : undefined;
    return {
      ...{ id: names[0], name: as ?? c?.name ?? names[0]!, key },
      menu: inside ? (c?.menu ?? []).map((m) => ({ name: m.name, on: !!m.on, run: m.run })) : undefined,
      // As ⌘K does: a sheet that is open makes room first.
      run:
        run &&
        (() => {
          sheet.setPanel(null);
          run();
        }),
    };
  };
  const mine = rows.view === 'mine';
  const show = (view: 'queue' | 'mine') =>
    calm.focused
      ? undefined
      : () => {
          sheet.setPanel(null);
          moves.show(view);
        };
  return [
    {
      name: 'File',
      lines: [
        { name: 'Open a link or a PR…', key: 'search', run: () => sheet.setPanel('search') },
        '-',
        cmd(['Open on GitHub']),
        { name: 'Copy link', chord: '⇧⌘c', run: rows.pr && (() => copy(sift, rows.pr!.raw.url, 'The link')) },
        cmd(['Sync with GitHub'], { key: 'sync' }),
        '-',
        { own: 'close' },
      ],
    },
    {
      name: 'Edit',
      lines: [
        // Never grey: a text box has an undo of its own, which this page does not hear of.
        { name: 'Undo', key: 'undo', run: undo },
        { own: 'redo' },
        '-',
        { own: 'cut' },
        { own: 'copy' },
        { own: 'paste' },
        { own: 'all' },
        '-',
        cmd(['Find in the diff'], { key: 'find' }),
      ],
    },
    {
      name: 'View',
      lines: [
        { name: 'PRs to review', key: 'queue', on: !mine, run: show('queue') },
        { name: 'Your PRs', key: 'mine', on: mine, run: show('mine') },
        '-',
        cmd(['Show everything', 'Show only what you need now'], { key: 'everything' }),
        cmd(['Show the whole diff', 'Show less of the diff']),
        cmd(['Sort the list'], { as: 'Sort', inside: true }),
        cmd(['Layout'], { inside: true }),
        '-',
        cmd(['Fold the left side', 'Unfold the left side'], { key: 'foldLeft' }),
        cmd(['Fold the right side', 'Unfold the right side'], { key: 'foldRight' }),
        '-',
        { name: 'Larger text', key: 'larger', run: () => look.resize(0.5) },
        { name: 'Smaller text', key: 'smaller', run: () => look.resize(-0.5) },
        cmd(['Switch light and dark']),
        '-',
        { own: 'full' },
      ],
    },
    {
      name: 'Go',
      lines: [
        cmd(['Go to Home'], { as: 'Home' }),
        '-',
        cmd(['Next PR']),
        cmd(['Previous PR']),
        '-',
        cmd(['Next place to read']),
        cmd(['Previous place to read']),
        cmd(['Back to the line you left']),
        '-',
        cmd([`${by('read')}'s take`]),
        cmd(['Show the commits'], { as: 'Commits' }),
        cmd(['Log of the first failed check', 'Close the log']),
      ],
    },
    {
      name: 'Review',
      lines: [
        cmd(['Approve'], { as: 'Approve…', instead: hold.onlyAsk }),
        cmd(['Finish the review'], { as: 'Finish the review…', instead: hold.onlyAsk }),
        '-',
        cmd(['Comment on the whole PR']),
        cmd([`Draft a review with ${by('review')}`, 'Check the draft against the new code']),
        cmd(['Mark the file viewed']),
        cmd(['Snooze, or wake'], { as: 'Snooze…' }),
        '-',
        cmd(['Merge', 'Mark ready for review', 'Stop merging'], { as: mine ? undefined : 'Merge…' }),
        cmd(['Update the branch from '], { as: 'Update the branch' }),
        cmd([`Fix in ${fixer()}`]),
        '-',
        cmd(['Start focus mode', 'Leave focus mode']),
      ],
    },
  ];
}
export const helpOf = (sift: Sift, all: Command[]): Entries => [
  { name: 'Sift help', run: () => sift.sheet.setPanel('help') },
  { name: 'All keys', run: () => sift.sheet.setPanel('keys') },
  { name: "What's new", run: all.find((c) => c.name === "Settings: What's new")?.run },
];
