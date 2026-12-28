import { expect, test } from 'bun:test';
import { makeChecker } from '../typed/checker';
import { files } from '../typed/files';
import { TEMPLATE } from './useWriting';

test('what a new plugin starts from can be saved as it is', () => {
  const checker = makeChecker(files());
  expect(checker.check(TEMPLATE).faults).toEqual([]);
  expect(checker.format(TEMPLATE, 0, 0).source.trimEnd()).toBe(TEMPLATE);
});
