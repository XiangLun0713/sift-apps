import { expect, test } from 'bun:test';
import { posted, toReview } from '../talk';
import { codeOn, inShort, moveSpan, spanOf, suggestion, withSuggestion } from './span';

const PATCH = ['@@ -1,3 +1,4 @@', ' a', '-b', '+B', '+c', ' d', '@@ -20,2 +21,2 @@', ' x', ' y'].join('\n');

test('a comment stays within its part of the patch, whichever way you go', () => {
  expect(spanOf(PATCH, 'RIGHT', 2, 3)).toEqual({ start: 2, line: 3 });
  expect(spanOf(PATCH, 'RIGHT', 3, 1)).toEqual({ start: 1, line: 3 });
  expect(spanOf(PATCH, 'RIGHT', 3, 22)).toEqual({ start: 3, line: 4 });
  expect(spanOf(PATCH, 'LEFT', 1, 3)).toEqual({ start: 1, line: 3 });
  expect(spanOf(PATCH, 'RIGHT', 2, 2)).toEqual({ line: 2 });
});
test('a suggestion has the code as it is now, and nothing in that code can end it', () => {
  expect(codeOn(PATCH, { start: 2, line: 4 })).toBe('B\nc\nd');
  expect(codeOn(PATCH, { start: 4, line: 21 })).toBeNull();
  expect(suggestion('a ```` b')).toBe('`````suggestion\na ```` b\n`````');
  const { text, from, to } = withSuggestion('Shorter: ', 'B\nc');
  expect(text).toBe('Shorter:\n\n```suggestion\nB\nc\n```');
  expect(text.slice(from, to)).toBe('B\nc');
  expect(inShort(text)).toBe('Shorter:\n\nSuggests other code.');
});
test('lines move together or not at all', () => {
  expect(moveSpan({ start: 3, line: 5 }, (n) => n + 2)).toEqual({ start: 5, line: 7 });
  expect(moveSpan({ start: 3, line: 5 }, (n) => (n === 4 ? null : n))).toBeNull();
  expect(moveSpan({ start: 3, line: 5 }, (n) => (n > 3 ? n + 1 : n))).toBeNull();
  expect(moveSpan({ line: 5 }, (n) => n)).toEqual({ line: 5 });
});
test('GitHub hears where a comment starts, and a tag never spoils its code', () => {
  const note = { id: 'n', path: 'a.ts', side: 'RIGHT', tag: 'S', text: suggestion('x') } as const;
  expect(posted({ ...note, line: 2 }, 'letters')).toBe('[S]\n\n```suggestion\nx\n```');
  const { comments } = toReview({ verdict: 'COMMENT', notes: [{ ...note, start: 2, line: 4 }] }, 'abc', 'none');
  expect(comments[0]).toMatchObject({ start_line: 2, start_side: 'RIGHT', line: 4 });
});
