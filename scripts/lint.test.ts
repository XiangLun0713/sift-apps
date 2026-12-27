import { expect, test } from 'bun:test';
import { count, findings, lowered, over, under } from './lint';

test('a new finding is over, also in a file that already has some', () => {
  expect(over({ 'a x': 2, 'b x': 1 }, { 'a x': 1 })).toEqual(['a x', 'b x']);
  expect(over({ 'a x': 1 }, { 'a x': 1 })).toEqual([]);
});
test('writing the counts can only lower them', () => {
  expect(under({ 'a x': 1 }, { 'a x': 2, 'b x': 1 })).toEqual(['a x', 'b x']);
  expect(lowered({ 'a x': 1, 'c x': 9 }, { 'a x': 2, 'b x': 1 })).toEqual({ 'a x': 1 });
});
test('a report is counted by file and rule, and a comment that turns off nothing counts too', () => {
  const messages = [
    { ruleId: 'radix', message: 'Add 10', line: 2 },
    { ruleId: 'radix', message: 'Add 10', line: 9 },
    { ruleId: null, message: 'Unused comment' },
  ];
  expect(count(findings([{ filePath: '/sift/src/a.ts', messages }], '/sift'))).toEqual({
    'src/a.ts radix': 2,
    'src/a.ts no-rule': 1,
  });
});
