import { expect, test } from 'bun:test';
import type { Draft, Note } from '../talk';
import { canSay, going, picked, whole } from './words';

const note = (over: Partial<Note> = {}): Note => ({
  id: 'n',
  path: 'src/a.ts',
  line: 1,
  side: 'RIGHT',
  tag: null,
  text: 'x',
  ...over,
});
const draft = (over: Partial<Draft>): Draft => ({ verdict: 'COMMENT', notes: [], ...over });
const three = [note({ by: 'claude' }), note({ by: 'claude' }), note({ by: 'claude' })];

test('the button says the verdict, what goes out and what stays behind', () => {
  expect(whole(draft({ verdict: 'REQUEST_CHANGES', notes: [note(), ...three] }))).toBe(
    'Request changes, 1 comment, leave 3 behind',
  );
  expect(
    whole(draft({ notes: [note(), note({ by: 'claude', keep: true }), note({ by: 'claude', keep: false })] })),
  ).toBe('Comment, 2 comments');
  expect(whole(draft({ verdict: 'APPROVE' }))).toBe('Approve');
});
test('so does the message with Undo', () => {
  expect(going(draft({ verdict: 'REQUEST_CHANGES', notes: [note(), ...three] }), 'web #1')).toBe(
    'Requesting changes on web #1, 1 comment, 3 left behind',
  );
  expect(going(draft({ notes: [note(), note()] }), 'web #1')).toBe('Posting 2 comments on web #1');
  expect(going(draft({ verdict: 'APPROVE' }), 'web #1')).toBe('Approving web #1');
});
test('a verdict counts only when you picked it, and only an approval needs no comment', () => {
  expect(picked(draft({ verdict: 'REQUEST_CHANGES', notes: [note()] }))).toBeNull();
  expect(picked(draft({ verdict: 'REQUEST_CHANGES', notes: [note()], chosen: true }))).toBe('REQUEST_CHANGES');
  expect(picked(draft({ chosen: true, notes: three }))).toBeNull();
  expect(canSay(draft({ notes: three }), 'APPROVE')).toBe(true);
});
