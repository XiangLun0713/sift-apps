import { expect, test } from 'bun:test';
import { FEATURES } from '../features';
import { CORE } from './layouts';
import { canTurnOff, PARTS, startOrder } from './parts';
import { SECTIONS } from './places';

test('every part of Sift is in the list, in the order of the brief', () => {
  const all = Object.keys(PARTS);
  expect(all.toSorted()).toEqual([...Object.keys(CORE), ...Object.keys(SECTIONS)].toSorted());
  const at = (id: string) => FEATURES.findIndex((f) => f.id === id.split('/')[0]);
  const order = startOrder(['plugins/Mine']).map(at);
  expect(order).toEqual(order.toSorted((a, b) => a - b));
});

test('what holds a PR back or warns you can never be turned off', () => {
  expect(Object.keys(PARTS).filter(canTurnOff)).toEqual([
    'own/nudge',
    'panels/pictures',
    'panels/comments',
    'reading-aids/uses',
    'service/said',
  ]);
  expect(canTurnOff('stack/layers')).toBe(false);
  expect(canTurnOff('constructor')).toBe(false);
});
