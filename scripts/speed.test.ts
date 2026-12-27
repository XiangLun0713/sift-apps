import { expect, test } from 'bun:test';
import { looser, slower } from './speed';

const limits = { 'Next PR: time': { measured: 1, limit: 2 }, 'Next PR: files drawn': { measured: 6, limit: 6 } };

test('what is within its limit passes, also right at it', () => {
  expect(slower({ 'Next PR: time': 1.9, 'Next PR: files drawn': 6 }, limits)).toEqual([]);
});
test('what got slower is named, with what it was, what it is and what is allowed', () => {
  expect(slower({ 'Next PR: time': 2.5, 'Next PR: files drawn': 12 }, limits)).toEqual([
    'Next PR: time went from 1 to 2.50, and 2 is allowed.',
    'Next PR: files drawn went from 6 to 12, and 6 is allowed.',
  ]);
});
test('a number without a limit fails, and so does a limit nobody measured', () => {
  expect(slower({ 'Next PR: time': 1, 'Next PR: lines drawn': 3 }, limits)).toEqual([
    'Next PR: lines drawn has no limit in quality/speed.json. It is 3 now.',
    'Next PR: files drawn has a limit in quality/speed.json, but was not measured.',
  ]);
});
test('a limit may go down or be new, but never go up or away', () => {
  const lower = { ...limits, 'Next PR: time': { measured: 1, limit: 1.5 }, New: { measured: 1, limit: 1 } };
  expect(looser(lower, limits)).toEqual([]);
  expect(looser(limits, {})).toEqual([]);
  expect(looser(limits, lower)).toHaveLength(2);
});
