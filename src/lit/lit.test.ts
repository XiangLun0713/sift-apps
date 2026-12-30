import { expect, test } from 'bun:test';
import { couldLight, countUse, isKnown, KNOWN, LIGHTS, pauseFor, type Used, usedBefore } from './lit';

const now = { busy: false, home: false, reads: true, decides: false };

test('only keys that move and read can light, and never one that decides', () => {
  expect([...LIGHTS]).toEqual(['go', 'nextPlace', 'scroll']);
  expect(couldLight({ ...now, decides: true }, {})).toEqual(['scroll']);
  expect(couldLight({ ...now, home: true }, {})).toEqual(['go']);
  expect(couldLight({ ...now, reads: false }, {})).toEqual([]);
  expect(couldLight({ ...now, busy: true }, {})).toEqual([]);
});

test('three uses by yourself and it never lights again, and one with the light does not count', () => {
  let used: Used = countUse({}, 'nextPlace', true);
  expect(used).toEqual({});
  const pauses = [];
  for (let i = 0; i < KNOWN; i++) {
    expect(couldLight(now, used)).toEqual(['nextPlace', 'scroll']);
    pauses.push(pauseFor(used, 'nextPlace'));
    used = countUse(used, 'nextPlace', false);
  }
  expect(pauses).toEqual([4_000, 8_000, 12_000]);
  expect(isKnown(used, 'nextPlace')).toBe(true);
  expect(couldLight(now, used)).toEqual(['scroll']);
  expect(countUse(used, 'nextPlace', false)).toBe(used);
});

test('who had Sift before knows what they pressed then', () => {
  expect(couldLight(now, usedBefore(['nextPlace', 'approve']))).toEqual(['scroll']);
});
