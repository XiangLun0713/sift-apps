import { expect, test } from 'bun:test';
import { lowered, over, under } from './lint';

test('a new finding is over, also in a file that already has some', () => {
  expect(over({ 'a x': 2, 'b x': 1 }, { 'a x': 1 })).toEqual(['a x', 'b x']);
  expect(over({ 'a x': 1 }, { 'a x': 1 })).toEqual([]);
});
test('writing the counts can only lower them', () => {
  expect(under({ 'a x': 1 }, { 'a x': 2, 'b x': 1 })).toEqual(['a x', 'b x']);
  expect(lowered({ 'a x': 1, 'c x': 9 }, { 'a x': 2, 'b x': 1 })).toEqual({ 'a x': 1 });
});
