import { expect, test } from 'bun:test';
import type { Note } from '../talk';
import { inTheMiddle } from './open';

const NOTHING = { undo: null, leaving: false, reply: null, draft: undefined, sheet: false };
const note = (over: Partial<Note>): Note => ({
  id: '1',
  path: null,
  line: 0,
  side: 'RIGHT',
  tag: null,
  text: 'Why?',
  ...over,
});

test('a restart waits for an undo, a reply, a review and an open sheet', () => {
  expect(inTheMiddle(NOTHING)).toBe('');
  expect(inTheMiddle({ ...NOTHING, undo: 'Approving' })).toContain('undo');
  expect(inTheMiddle({ ...NOTHING, leaving: true })).toContain('GitHub');
  expect(inTheMiddle({ ...NOTHING, reply: { thread: 't', inList: false, text: 'Yes' } })).toContain('reply');
  expect(inTheMiddle({ ...NOTHING, sheet: true })).toContain('open');
  const draft = (over: Partial<Note>) =>
    inTheMiddle({ ...NOTHING, draft: { verdict: 'COMMENT', notes: [note(over)] } });
  expect(draft({})).toContain('review');
  expect(draft({ by: 'claude' })).toContain('review');
});

test('an empty box and comments you dropped hold nothing up', () => {
  expect(inTheMiddle({ ...NOTHING, reply: { thread: 't', inList: false, text: ' ' } })).toBe('');
  const notes = [note({ text: '' }), note({ by: 'claude', keep: false })];
  expect(inTheMiddle({ ...NOTHING, draft: { verdict: 'COMMENT', notes } })).toBe('');
});
