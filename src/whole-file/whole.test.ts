import { expect, test } from 'bun:test';
import type { ChangedFile } from '../model';
import { restand } from '../review';
import { type Draft, type Note, toReview } from '../talk';

const note: Note = { id: 'n', path: 'art/logo.png', line: 0, side: 'RIGHT', tag: 'Q', text: 'Still used?' };
const draft: Draft = { verdict: 'COMMENT', notes: [note] };
const file = (path: string): ChangedFile => ({ path, status: 'modified', add: 0, del: 0, patch: null });

test('a comment on a file is sent as one, and never as a line 0', () => {
  const sent = toReview(draft, 'abc', 'letters');
  expect(sent.files).toEqual([{ path: 'art/logo.png', body: '[Q] Still used?' }]);
  expect(sent.comments).toEqual([]);
});
test('after a push it stays on its file, and goes to the whole PR when the file is gone', () => {
  const after = (now: ChangedFile[]) => restand(draft, [], null, [file('art/logo.png')], now, 'new').draft.notes[0]!;
  expect(after([file('art/logo.png')])).toMatchObject({ path: 'art/logo.png', line: 0 });
  expect(after([file('b.ts')])).toMatchObject({ path: null, text: '`logo.png`: Still used?' });
});
