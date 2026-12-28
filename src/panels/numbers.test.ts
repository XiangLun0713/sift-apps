import { afterEach, expect, test } from 'bun:test';
import { give, keymapOf, PRESETS as KEYMAPS } from '../keyboard/keymap';
import { applyKeys, type KeyId, keyLabel, PLAIN, pressed } from '../keys';
import { fold, move, preset, step } from './layouts';
import { numberOf, panelAt } from './numbers';
import { COMMENTS, LOG } from './places';

afterEach(() => applyKeys(PLAIN));
const press = (key: string, more = {}) => ({ key, metaKey: false, shiftKey: false, ...more });
const label = (id: KeyId | undefined) => id && keyLabel(id);

test('the list, the brief and the code are 1, 2 and 3 wherever they stand', () => {
  let l = preset('today');
  for (const [id, to] of [
    ['list', 'bottom'],
    ['code', 'left'],
    ['brief', 'right'],
  ] as const)
    l = move(l, id, to);
  l = move(l, COMMENTS, 'left');
  expect(['list', 'brief', 'code', COMMENTS].map((id) => label(numberOf(l, id)))).toEqual(['1', '2', '3', '4']);
});

test('the others go by place and then by order, and folding a place changes nothing', () => {
  let l = preset('today');
  for (const [id, to] of [
    ['a/bottom', 'bottom'],
    ['a/right', 'right'],
    ['a/middle', 'middle'],
    [COMMENTS, 'left'],
    [LOG, 'left'],
  ] as const)
    l = move(l, id, to);
  const all = [COMMENTS, LOG, 'a/middle', 'a/right', 'a/bottom'];
  const numbers = (x = l) => all.map((id) => label(numberOf(x, id)));
  expect(numbers()).toEqual(['4', '5', '6', '7', '8']);
  expect(numbers(fold(l, 'left'))).toEqual(numbers());
  expect(numbers(step(l, LOG, -1))).toEqual(['5', '4', '6', '7', '8']);
  expect(panelAt(l, 'panel7')).toBe('a/right');
  expect(panelAt(l, 'panel9')).toBeUndefined();
});

test('the tenth panel has no number, and neither has one that stands in the brief', () => {
  const l = Array.from({ length: 7 }, (_, i) => `a/${i}`).reduce((x, id) => move(x, id, 'right'), preset('today'));
  expect(label(numberOf(l, 'a/5'))).toBe('9');
  expect(numberOf(l, 'a/6')).toBeUndefined();
  expect(numberOf(l, COMMENTS)).toBeUndefined();
});

test('a key you chose yourself wins over the number of a panel, and the others keep theirs', () => {
  applyKeys(give(keymapOf({}), 'approve', '2'));
  const l = preset('today');
  expect(pressed(press('2'))).toBe('approve');
  expect(['list', 'brief', 'code'].map((id) => label(numberOf(l, id)))).toEqual(['1', undefined, '3']);
});

test('in every start the digits are free for the panels, and ⌘1 and ⌘2 open the lists', () => {
  for (const start of Object.values(KEYMAPS)) {
    const map = keymapOf(start);
    applyKeys(map);
    expect(Object.values(map).filter((k) => /\d/.test(k))).toEqual([]);
    expect(['1', '2'].map((k) => pressed(press(k, { metaKey: true })))).toEqual(['queue', 'mine']);
    expect(['1', '9'].map((k) => pressed(press(k), 'panel'))).toEqual(['panel1', 'panel9']);
    expect(keyLabel('queue')).toBe('⌘1');
  }
});

test('Vim keys kept from before the panels had numbers stay as they were', () => {
  // Vim gave the pet 3 then, because every letter was taken.
  const kept = { ...KEYMAPS.Vim, inspect: 'z', pet: '3', script: 'n' };
  const map = keymapOf(kept);
  expect(map).toMatchObject(kept);
  applyKeys(map);
  expect(pressed(press('3'))).toBe('pet');
  expect(numberOf(preset('today'), 'code')).toBeUndefined();
});

test('a list with a key of its own keeps it, also when that is 1 or 2', () => {
  const map = keymapOf({ queue: 'j', mine: '1' });
  applyKeys(map);
  expect([press('j'), press('1'), press('2')].map((e) => pressed(e))).toEqual(['queue', 'mine', undefined]);
  expect(keyLabel('queue')).toBe('J');
});
