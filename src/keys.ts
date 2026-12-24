/** Every key, by what you are doing. The letter is the first one of the word where that is possible. */
export const KEYS: [string, [string, string][]][] = [
  [
    'Move',
    [
      ['Previous or next PR', '↑ ↓'],
      ['Previous or next place to read', '← →'],
      ['Scroll the diff', 'Space'],
      ['PRs to review, or yours', '1 2'],
      ['Search for any PR or action', '⌘K'],
      ['Find in the diff', '⌘F'],
      ['Next or previous match', '⌘G ⇧⌘G'],
    ],
  ],
  [
    'Review',
    [
      ['Approve', 'A'],
      ['Comment', 'C'],
      ['Draft a review with Claude', 'D'],
      ['Yes, keep a drafted comment', 'Y'],
      ['Drop a drafted comment', 'X'],
      ['Edit a drafted comment', 'E'],
      ['Post, or confirm', '⌘⏎'],
      ['Viewed: mark the file', 'V'],
      ['Snooze, or wake', 'S'],
      ['Focus mode', 'F'],
    ],
  ],
  [
    'Read',
    [
      ["Claude's take", 'T'],
      ["Body: the author's description", 'B'],
      ['Whole diff, or only what matters', 'W'],
      ['Log of the first failed check', 'L'],
      ['Run failed checks again', 'R'],
    ],
  ],
  [
    'Your own PR',
    [
      ['Mark ready, merge or reopen', 'M'],
      ['Edit text, labels and reviewers', 'E'],
      ['Update from the target branch', 'U'],
      ['Hand over to Claude Code', 'H'],
    ],
  ],
  [
    'App',
    [
      ['Undo', 'Z'],
      ['Sync with GitHub', '⌘R'],
      ['Settings', '⌘,'],
      ['Open on GitHub', 'G'],
      ['Hide or show the list', '\\'],
      ['Smaller or larger text', '⌘− ⌘+'],
      ['All keys', '?'],
      ['Close, or go back', 'esc'],
    ],
  ],
];
