import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';
import { copy } from './copy';
import type { Entries, Entry } from './model';

export type Menu = { name: string; lines: Entries };
/** The menus of Sift in the bar at the top of the screen. The same lines are always there, and grey when they can't do anything. */
export function barOf(sift: Sift, all: Command[], undo: () => void): Menu[] {
  const { rows, look, sheet, moves, calm } = sift;
  /** An action of ⌘K, by the names it can have. The first one shows while there is none, and names it for Rust. */
  const cmd = (names: string[], as?: string): Entry => {
    const c = all.find((x) => names.includes(x.name));
    const { key, menu, run } = c ?? {};
    return {
      ...{ id: names[0], name: as ?? c?.name ?? names[0]!, key },
      menu: menu?.map((m) => ({ name: m.name, on: !!m.on, run: m.run })),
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
        cmd(['Sync with GitHub']),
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
        cmd(['Find in the diff']),
      ],
    },
    {
      name: 'View',
      lines: [
        { name: 'PRs to review', key: 'queue', on: !mine, run: show('queue') },
        { name: 'Your PRs', key: 'mine', on: mine, run: show('mine') },
        '-',
        cmd(['Show everything', 'Show only what you need now']),
        cmd(['Show the whole diff', 'Show less of the diff']),
        cmd(['Sort the list'], 'Sort'),
        cmd(['Layout']),
        '-',
        cmd(['Fold the left side', 'Unfold the left side']),
        cmd(['Fold the right side', 'Unfold the right side']),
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
        cmd(['Go to Home'], 'Home'),
        '-',
        cmd(['Next PR']),
        cmd(['Previous PR']),
        '-',
        cmd(['Next place to read']),
        cmd(['Previous place to read']),
        cmd(['Back to the line you left']),
        '-',
        cmd(["Claude's take"]),
        cmd(['Show the commits'], 'Commits'),
        cmd(['Log of the first failed check', 'Close the log']),
      ],
    },
    {
      name: 'Review',
      lines: [
        cmd(['Approve'], 'Approve…'),
        cmd(['Finish the review'], 'Finish the review…'),
        '-',
        cmd(['Comment on the whole PR']),
        cmd(['Draft a review with Claude', 'Check the draft against the new code']),
        cmd(['Mark the file viewed']),
        cmd(['Snooze, or wake'], 'Snooze…'),
        '-',
        cmd(['Merge', 'Mark ready for review', 'Stop merging'], mine ? undefined : 'Merge…'),
        cmd(['Update the branch from main'], 'Update the branch'),
        cmd(['Fix in Claude Code']),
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
