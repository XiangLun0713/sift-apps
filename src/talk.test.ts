import { expect, test } from 'bun:test';
import { type Draft, type Note, toReview } from './talk';

const note = (over: Partial<Note>): Note => ({
  id: 'x',
  path: 'a.ts',
  line: 3,
  side: 'RIGHT',
  tag: null,
  text: 'ok?',
  ...over,
});
test('the tag goes in front, and only when there is one', () => {
  const d: Draft = {
    verdict: 'COMMENT',
    notes: [note({ tag: 'Q' }), note({ text: ' plain ' }), note({ path: null, text: 'overall', tag: 'S' })],
  };
  const r = toReview(d, 'abc', 'letters');
  expect(r.comments.map((c) => c.body)).toEqual(['[Q] ok?', 'plain']);
  expect(r.body).toBe('[S] overall');
  expect(r.commit).toBe('abc');
});
test('empty comments are never posted', () => {
  expect(toReview({ verdict: 'APPROVE', notes: [note({ text: '  ', tag: 'R' })] }, 'abc', 'letters').comments).toEqual(
    [],
  );
});
test('the kind of comment is written the way you chose', () => {
  const said = (style: 'letters' | 'words' | 'none') =>
    toReview({ verdict: 'COMMENT', notes: [note({ tag: 'S', text: 'x' })] }, 'abc', style).comments[0]!.body;
  expect([said('letters'), said('words'), said('none')]).toEqual(['[S] x', 'Suggestion: x', 'x']);
});
