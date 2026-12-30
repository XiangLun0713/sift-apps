import { HELP, type KeyId, type Keymap, PLAIN } from '../keys';

/** Actions with only an arrow or a key with ⌘. They can have a plain key as well. */
const MORE: KeyId[] = ['previousPr', 'nextPr', 'previousPlace', 'nextPlace', 'queue', 'mine', 'search', 'find'];
const canChange = (id: KeyId) => id in PLAIN || MORE.includes(id);

/** Where the sheet behind ? has one line for two keys. */
const NAMES: Partial<Record<KeyId, string>> = {
  previousPr: 'Previous PR',
  nextPr: 'Next PR',
  previousPlace: 'Previous place to read',
  nextPlace: 'Next place to read',
  queue: 'PRs to review',
  mine: 'Your PRs',
};
/** Every action whose key can change, in the order of that sheet. */
export const ACTIONS: { title: string; all: { id: KeyId; name: string }[] }[] = [];
const seen = new Set<KeyId>();
for (const [title, rows] of HELP) {
  const all = rows.flatMap(([name, ...ids]) =>
    ids.filter((id) => canChange(id) && !seen.has(id)).map((id) => ({ id, name: NAMES[id] ?? name })),
  );
  for (const { id } of all) seen.add(id);
  if (all.length) ACTIONS.push({ title, all });
}
const ALL = ACTIONS.flatMap((g) => g.all);
export const nameOf = (id: KeyId) => ALL.find((a) => a.id === id)!.name;

/** A key that can be pressed alone, as it is kept. Not Space, ⏎ or an arrow, which always do the same. */
export function plain(key: unknown): string | undefined {
  const k = typeof key === 'string' ? key.toLowerCase() : '';
  return k.length === 1 && k.trim() ? k : undefined;
}

export const holderOf = (map: Keymap, key: string) => ALL.find(({ id }) => map[id] === key)?.id;

/**
 * Every action with its key, from only the ones that were changed. No key is given twice. An action whose own key is
 * taken, also by a change from before that action existed, gets a free one, so nothing is left without a key.
 */
export function keymapOf(changed: Keymap): Keymap {
  const map: Keymap = {};
  for (const { id } of ALL) {
    const key = plain(changed?.[id]);
    if (key && !holderOf(map, key)) map[id] = key;
  }
  const rest = ALL.filter(({ id }) => !map[id] && PLAIN[id]);
  // First those that can keep their own, so that a free key is not somebody's.
  for (const { id } of rest) if (!holderOf(map, PLAIN[id]!)) map[id] = PLAIN[id];
  for (const { id } of rest)
    // In another order, keys that people have would change.
    map[id] ??= [...id.toLowerCase(), ...'abcdefghijklmnopqrstuvwxyz-=[];0987654321'].find((k) => !holderOf(map, k));
  return map;
}
export const changedIn = (map: Keymap): Keymap =>
  Object.fromEntries(ALL.filter(({ id }) => map[id] && map[id] !== PLAIN[id]).map(({ id }) => [id, map[id]]));

/** Gives an action this key, or no plain key. Whatever had the key gets the old one in return. */
export function give(map: Keymap, id: KeyId, key: string | undefined): Keymap {
  const holder = key && holderOf(map, key);
  const next = { ...map, [id]: key };
  if (holder && holder !== id) next[holder] = map[id];
  return keymapOf(changedIn(next));
}

/**
 * Keys that hands may already know. Each says only what differs from Sift.
 * J goes back and K goes on, on purpose the other way round than in Vim and Gmail.
 */
export const PRESETS: Record<string, Keymap> = {
  Sift: {},
  Vim: {
    previousPr: 'j',
    nextPr: 'k',
    previousPlace: 'h',
    nextPlace: 'l',
    find: '/',
    undo: 'u',
    update: 'p',
    layouts: 'o',
    handOff: 'i',
  },
  Gmail: {
    previousPr: 'j',
    nextPr: 'k',
    search: '/',
    approve: 'e',
    edit: 'a',
    comment: 'r',
    rerun: 'n',
    snooze: 'b',
    description: 'i',
  },
};
export const presetOf = (map: Keymap) =>
  Object.keys(PRESETS).find((name) => {
    const other = keymapOf(PRESETS[name]!);
    return ALL.every(({ id }) => map[id] === other[id]);
  });
