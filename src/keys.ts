/** `press` is the key as the browser names it, in lower case, behind ⇧ and ⌘ when it needs them. */
type Key = { label: string; press: string[]; in?: 'snooze' };
const key = (label: string, ...press: string[]): Key => ({ label, press });

/**
 * Every key, once. What handles a key, ⌘K, the sheet behind ? and the buttons all read it here.
 * The letter is the first one of the word where that is possible.
 */
const TABLE = {
  previousPr: key('↑', 'arrowup'),
  nextPr: key('↓', 'arrowdown'),
  previousPlace: key('←', 'arrowleft'),
  nextPlace: key('→', 'arrowright'),
  scroll: key('Space', ' '),
  previousLine: key('⇧↑', '⇧arrowup'),
  nextLine: key('⇧↓', '⇧arrowdown'),
  goBack: key('⇧B', '⇧b'),
  queue: key('1', '1', '⌘1'),
  mine: key('2', '2', '⌘2'),
  search: key('⌘K', '⌘k'),
  find: key('⌘F', '⌘f'),
  nextMatch: key('⌘G', '⌘g'),
  previousMatch: key('⇧⌘G', '⇧⌘g'),

  approve: key('A', 'a'),
  comment: key('C', 'c'),
  draft: key('D', 'd'),
  questions: key('Q', 'q'),
  keep: key('Y', 'y'),
  drop: key('X', 'x'),
  edit: key('E', 'e'),
  confirm: key('⌘⏎', '⌘enter'),
  viewed: key('V', 'v'),
  snooze: key('S', 's'),
  focus: key('F', 'f'),

  take: key('T', 't'),
  description: key('B', 'b'),
  whole: key('W', 'w'),
  guard: key('⇧G', '⇧g'),
  inspect: key('I', 'i'),
  script: key('K', 'k'),
  log: key('⇧L', '⇧l'),
  rerun: key('R', 'r'),

  merge: key('M', 'm'),
  update: key('U', 'u'),
  handOff: key('H', 'h'),

  undo: key('Z', 'z', '⌘z'),
  sync: key('⌘R', '⌘r'),
  settings: key('⌘,', '⌘,'),
  github: key('G', 'g'),
  layouts: key('L', 'l'),
  pet: key('P', 'p'),
  terminal: key('⌃`', '⌃`'),
  list: key('\\', '\\'),
  smaller: key('⌘−', '⌘-'),
  larger: key('⌘+', '⌘+', '⌘='),
  resetText: key('⌘0', '⌘0'),
  help: key('?', '?'),
  close: key('esc', 'escape', '⌘escape'),
  go: key('⏎', 'enter'),

  untilMorning: { ...key('1', '1'), in: 'snooze' },
  untilPush: { ...key('2', '2'), in: 'snooze' },
} satisfies Record<string, Key>;

export type KeyId = keyof typeof TABLE;
export const KEYS: Record<KeyId, Key> = TABLE;
const ALL = Object.entries(KEYS) as [KeyId, Key][];

/** The keys the user can change: the ones pressed alone. Arrows, Space, ⏎, esc and keys with ⌘ always stay. */
export type Keymap = Partial<Record<KeyId, string>>;
const isPlain = (press: string) => press.length === 1 && press !== ' ';
export const PLAIN: Keymap = Object.fromEntries(
  ALL.flatMap(([id, k]) => (k.in ? [] : k.press.filter(isPlain).map((press) => [id, press]))),
);
let chosen = PLAIN;
/** From now on these are the plain keys, for what is pressed and for every label. */
export const applyKeys = (map: Keymap) => {
  chosen = map;
};

/** How a plain key is written on a button. */
export const written = (press: string) => (press.toUpperCase().length === 1 ? press.toUpperCase() : press);
/** A key as people read it. */
export function keyLabel(id: KeyId) {
  const own = KEYS[id].in ? undefined : chosen[id];
  return own ? written(own) : KEYS[id].label;
}

/** The key that was pressed. The snooze question has keys of its own. */
export function pressed(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'shiftKey'>, place?: Key['in']): KeyId | undefined {
  const press = `${e.metaKey ? '⌘' : ''}${e.key.toLowerCase()}`;
  const has = (id: KeyId, k: Key, p: string) =>
    !place && isPlain(p) ? chosen[id] === p : k.in === place && k.press.includes(p);
  const find = (p: string) => ALL.find(([id, k]) => has(id, k, p))?.[0];
  // Shift only matters to a key that asks for it.
  return (e.shiftKey ? find(`⇧${press}`) : undefined) ?? find(press);
}

/** The sheet behind ?, by what you are doing. */
export const HELP: [string, [string, ...KeyId[]][]][] = [
  [
    'Move',
    [
      ['Previous or next PR', 'previousPr', 'nextPr'],
      ['Previous or next place to read', 'previousPlace', 'nextPlace'],
      ['Previous or next line', 'previousLine', 'nextLine'],
      ['Back to the line you left', 'goBack'],
      ['Scroll the diff', 'scroll'],
      ['PRs to review, or yours', 'queue', 'mine'],
      ['Search for any PR, code or action', 'search'],
      ['Find in the diff', 'find'],
      ['Next or previous match', 'nextMatch', 'previousMatch'],
    ],
  ],
  [
    'Review',
    [
      ['Approve', 'approve'],
      ['Question: go to the next one, or have Claude write them', 'questions'],
      ["Yes, it's fine, or keep a drafted comment, or allow an AI", 'keep'],
      ['Comment, or ask the author about a question', 'comment'],
      ['Draft a review with Claude', 'draft'],
      ['Drop a drafted comment, or one to the author, or refuse an AI', 'drop'],
      ['Edit a drafted comment', 'edit'],
      ['Post, or confirm', 'confirm'],
      ['Viewed: mark the file', 'viewed'],
      ['Never say it again: a comment becomes a script', 'script'],
      ['Snooze, or wake', 'snooze'],
      ['Focus mode', 'focus'],
    ],
  ],
  [
    'Read',
    [
      ["Claude's take", 'take'],
      ["Body: the author's description", 'description'],
      ['Whole diff, or only what matters', 'whole'],
      ['Inspect a name: who else uses it', 'inspect'],
      ['Guard the line you are on, or stop', 'guard'],
      ['Log of the first failed check', 'log'],
      ['Run failed checks again', 'rerun'],
    ],
  ],
  [
    'Your own PR',
    [
      ['Mark ready, merge or reopen', 'merge'],
      ['Edit text, labels and reviewers', 'edit'],
      ['Update from the target branch', 'update'],
      ['Hand over to Claude Code', 'handOff'],
    ],
  ],
  [
    'App',
    [
      ['Undo', 'undo'],
      ['Sync with GitHub', 'sync'],
      ['Settings', 'settings'],
      ['Open on GitHub', 'github'],
      ['Layout', 'layouts'],
      ['Terminal and back, when it is on', 'terminal'],
      ['Hide or show the list', 'list'],
      ['Show or hide the pet', 'pet'],
      ['Smaller or larger text', 'smaller', 'larger'],
      ['All keys', 'help'],
      ['Close, or go back', 'close'],
    ],
  ],
];
