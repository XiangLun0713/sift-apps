import { afterEach, expect, test } from 'bun:test';
import { applyKeys, HELP, type KeyId, keyLabel, type Keymap, PLAIN, pressed } from '../keys';
import { ACTIONS, changedIn, give, keymapOf, nameOf, plain, presetOf, PRESETS } from './keymap';

afterEach(() => applyKeys(PLAIN));
const press = (key: string, more = {}) => pressed({ key, metaKey: false, shiftKey: false, ...more });
/** No key twice, and none of Sift's own actions without one. */
function whole(map: Keymap) {
  const keys = Object.values(map).filter(Boolean);
  expect(new Set(keys).size).toBe(keys.length);
  for (const id of Object.keys(PLAIN) as KeyId[]) expect(map[id]).toBeTruthy();
}

test('without changes the keys are the ones in the table', () => {
  expect(keymapOf({})).toEqual(PLAIN);
});

test('every key in the sheet that can change is on the page once, under a name of its own', () => {
  const all = ACTIONS.flatMap((g) => g.all);
  for (const id of Object.keys(PLAIN)) expect(all.map((a) => a.id as string)).toContain(id);
  expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
  expect(new Set(all.map((a) => a.name)).size).toBe(all.length);
  expect(ACTIONS.map((g) => g.title)).toEqual(HELP.map(([title]) => title));
});

test('a changed key works at once, in the label too, and the old one does the other action', () => {
  applyKeys(give(keymapOf({}), 'approve', 'e'));
  expect([press('e'), press('E', { shiftKey: true }), press('a')]).toEqual(['approve', 'approve', 'edit']);
  expect([keyLabel('approve'), keyLabel('edit')]).toEqual(['E', 'A']);
});

test('arrows, ⌘ and the snooze question keep their keys', () => {
  applyKeys(give(give(keymapOf(PRESETS.Vim!), 'approve', '1'), 'undo', '2'));
  expect([press('ArrowDown'), press('k'), press('Escape')]).toEqual(['nextPr', 'nextPr', 'close']);
  expect([press('k', { metaKey: true }), press('z', { metaKey: true })]).toEqual(['search', 'undo']);
  expect(press('1')).toBe('approve');
  expect(pressed({ key: '1', metaKey: false, shiftKey: false }, 'snooze')).toBe('untilMorning');
  expect(keyLabel('untilMorning')).toBe('1');
});

test('a key with ⇧ stays where it is, whatever its letter does alone', () => {
  for (const preset of Object.values(PRESETS)) {
    applyKeys(keymapOf(preset));
    const shifted = ['ArrowUp', 'ArrowDown', 'B', 'G'].map((k) => press(k, { shiftKey: true }));
    expect(shifted).toEqual(['previousLine', 'nextLine', 'goBack', 'guard']);
  }
  applyKeys(keymapOf(PRESETS.Gmail!));
  expect(press('b')).toBe('snooze');
});

test('an action that loses its key to one without a letter gets a free one', () => {
  const map = give(keymapOf({}), 'nextPr', 'a');
  whole(map);
  expect(map.nextPr).toBe('a');
  expect(map.approve).not.toBe('a');
  // And it stays there when something else changes.
  expect(give(map, 'focus', 'q').approve).toBe(map.approve);
});

test('with the keys of Vim and of Gmail, J is the previous PR and K the next', () => {
  for (const name of ['Vim', 'Gmail']) {
    applyKeys(keymapOf(PRESETS[name]!));
    expect([press('j'), press('k')]).toEqual(['previousPr', 'nextPr']);
  }
});

test('a letter can be taken off an action that has an arrow', () => {
  const map = give(keymapOf(PRESETS.Vim!), 'nextPr', undefined);
  expect(map.nextPr).toBeUndefined();
  whole(map);
});

test('each start is complete, gives what it says, and is known again', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    const map = keymapOf(preset);
    whole(map);
    expect(map).toMatchObject(preset);
    expect(presetOf(map)).toBe(name);
    expect(keymapOf(changedIn(map))).toEqual(map);
  }
  expect(presetOf(give(keymapOf({}), 'approve', 'q'))).toBeUndefined();
});

test('stored keys that make no sense are left out', () => {
  const bad = { approve: 'x', comment: 'x', gone: 'q', undo: 'Enter', draft: 5, focus: ' ' } as unknown as Keymap;
  const map = keymapOf(bad);
  whole(map);
  expect(map).toMatchObject({ approve: 'x', undo: 'z', draft: 'd', focus: 'f', comment: 'c' });
  expect(map).not.toHaveProperty('gone');
  for (const odd of [null, [], 'text']) expect(keymapOf(odd as unknown as Keymap)).toEqual(PLAIN);
});

test('only a key that writes one sign can be chosen', () => {
  expect(['K', 'é', '?', ' ', 'Enter', 'ArrowUp', 'Dead', 'Shift'].map(plain)).toEqual([
    'k',
    'é',
    '?',
    ...Array(5).fill(undefined),
  ]);
  expect(nameOf('approve')).toBe('Approve');
});

test('the layouts and the log of a failed check have a key each, whatever you start from', () => {
  for (const preset of Object.values(PRESETS)) {
    applyKeys(keymapOf(preset));
    expect(press(keyLabel('layouts').toLowerCase())).toBe('layouts');
    expect(press('L', { shiftKey: true })).toBe('log');
  }
});
