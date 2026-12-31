/** `press` is the key as the browser names it, in lower case, behind ⇧, ⌥ and ⌘ when it needs them. `in` is where it counts, apart from the other keys. */
type Key = { label: string; press: string[]; in?: 'snooze' | 'send' };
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
  queue: key('⌘1', '⌘1'),
  mine: key('⌘2', '⌘2'),
  search: key('⌘K', '⌘k'),
  everything: key('⌘.', '⌘.'),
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
  foldAll: key('⇧F', '⇧f'),
  onlyGone: key('O', 'o'),
  nextUse: key('N', 'n'),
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
  foldLeft: key('⌘B', '⌘b'),
  foldRight: key('⌥⌘B', '⌥⌘b'),
  foldBottom: key('⌘J', '⌘j'),
  smaller: key('⌘−', '⌘-'),
  larger: key('⌘+', '⌘+', '⌘='),
  resetText: key('⌘0', '⌘0'),
  help: key('?', '?'),
  close: key('esc', 'escape', '⌘escape'),
  go: key('⏎', 'enter'),

  untilMorning: { ...key('1', '1'), in: 'snooze' },
  untilPush: { ...key('2', '2'), in: 'snooze' },
  forGood: { ...key('3', '3'), in: 'snooze' },
  sayComment: { ...key('C', 'c'), in: 'send' },
  sayChanges: { ...key('R', 'r'), in: 'send' },
  sayApprove: { ...key('A', 'a'), in: 'send' },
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
let letters = true;
/** From now on these are the plain keys, for what is pressed and for every label. Without `on` no single letter or sign does anything. */
export const applyKeys = (map: Keymap, on = true) => {
  chosen = map;
  letters = on;
};
/** Whether a single letter does something. Some people turn that off, because a slip or a spoken word would press one. */
export const lettersOn = () => letters;
/** A letter, digit or sign without ⌘, ⌃ or ⌥. A capital is one too. */
const isLetter = (press: string) => isPlain(press.replace('⇧', ''));

/** How a plain key is written on a button. */
export const written = (press: string) => (press.toUpperCase().length === 1 ? press.toUpperCase() : press);
/** The key that does this now, as people read it. Empty when there is none, because single letters are off. */
export function ownKey(id: KeyId) {
  const { label, press, in: place } = KEYS[id];
  if (place) return letters || place === 'snooze' ? label : '';
  const own = letters && chosen[id];
  if (own) return written(own);
  if (letters || !press.some(isLetter)) return label;
  return press.find((p) => !isLetter(p))?.toUpperCase() ?? '';
}
/** The key to name in a sentence. What has none now is still in the search. */
export const keyLabel = (id: KeyId) => ownKey(id) || KEYS.search.label;

/** Whether this key is not the one Sift comes with. */
export const isYours = (id: KeyId) => letters && !KEYS[id].in && chosen[id] !== PLAIN[id];

type Press = Pick<KeyboardEvent, 'key' | 'metaKey' | 'shiftKey'> &
  Partial<Pick<KeyboardEvent, 'altKey' | 'code' | 'ctrlKey'>>;
/** The key that was pressed. The questions of snooze and of sending a review have keys of their own. */
export function pressed(e: Press, place?: Key['in']): KeyId | undefined {
  // With both, a key belongs to macOS, such as ⌃⌘F for full screen.
  if (e.metaKey && e.ctrlKey) return;
  const press = `${e.metaKey ? '⌘' : ''}${e.key.toLowerCase()}`;
  const has = (id: KeyId, k: Key, p: string) =>
    !place && isPlain(p) ? chosen[id] === p : k.in === place && k.press.includes(p);
  const find = (p: string) =>
    !letters && place !== 'snooze' && isLetter(p) ? undefined : ALL.find(([id, k]) => has(id, k, p))?.[0];
  // On a Mac ⌥ changes the letter that comes, so only then the key itself counts.
  const letter = e.altKey && /^Key([A-Z])$/.exec(e.code ?? '')?.[1];
  if (letter) return find(`⌥${e.metaKey ? '⌘' : ''}${letter.toLowerCase()}`);
  // Shift only matters to a key that asks for it.
  return (e.shiftKey ? find(`⇧${press}`) : undefined) ?? find(press);
}

/**
 * The sheet behind ?, by what you are doing. Each key stands in it once. Add to it, but leave the order: when two
 * actions want one key, the first here gets it, so another order would change keys that people have.
 */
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
      ['Show everything, or only what you need now', 'everything'],
      ['Find in the diff', 'find'],
      ['Next or previous match', 'nextMatch', 'previousMatch'],
      ['Take what is chosen, go into a stack, or do the next step on your own PR', 'go'],
    ],
  ],
  [
    'Review',
    [
      ['Approve', 'approve'],
      ['Question: go to the next one, or have Claude write them', 'questions'],
      ['Yes: tell the author about it, or allow an AI', 'keep'],
      ['Comment, or answer a question in your own words', 'comment'],
      ['Draft a review with Claude', 'draft'],
      ['Let a question or a drafted comment go, or refuse an AI', 'drop'],
      ['Edit a drafted comment, or your own PR', 'edit'],
      ['Post, or confirm', 'confirm'],
      ['Viewed: mark the file', 'viewed'],
      ['Never say it again: a comment becomes a script', 'script'],
      ['Snooze, or wake', 'snooze'],
      ['When it asks: until morning, until the next push, or for good', 'untilMorning', 'untilPush', 'forGood'],
      ['Before a review is sent: pick the verdict', 'sayComment', 'sayChanges', 'sayApprove'],
      ['Focus mode', 'focus'],
    ],
  ],
  [
    'Read',
    [
      ["Claude's take", 'take'],
      ["Body: the author's description", 'description'],
      ['Whole diff, or only what matters', 'whole'],
      ['Fold every file, or open them all', 'foldAll'],
      ['Inspect a name: who else uses it', 'inspect'],
      ['Next line with the name you follow', 'nextUse'],
      ['Only taken away: the names that are gone', 'onlyGone'],
      ['Guard the line you are on, or stop', 'guard'],
      ['Log of the first failed check', 'log'],
      ['Run failed checks again', 'rerun'],
    ],
  ],
  [
    'Your own PR',
    [
      ['Mark ready, merge or reopen', 'merge'],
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
      ['Fold or unfold the left side, the right side or the bottom', 'foldLeft', 'foldRight', 'foldBottom'],
      ['Show or hide the pet', 'pet'],
      ['Smaller, larger or normal text', 'smaller', 'larger', 'resetText'],
      ['Help, and all keys', 'help'],
      ['Close, go back, or go Home', 'close'],
    ],
  ],
];

/** What the mouse does without a button to show it. */
export const MOUSE: [what: string, how: string][] = [
  ['Comment on a line', 'Click its number'],
  ['Comment on several lines', 'Drag over their numbers'],
  ['Follow a name through the diff', 'Double-click it'],
  ['Go to a place on the map', 'Click it, or drag the frame'],
  ['Resize a column', 'Drag its edge'],
  ['Put a column back', 'Double-click its edge'],
  ['Move a section of the brief', 'Drag its name, or ⌥↑ ⌥↓'],
];
