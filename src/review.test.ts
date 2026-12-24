import { expect, test } from 'bun:test';
import type { ChangedFile } from './model';
import { lessons, plain, type RawDraft, restand, suggested, toAsk, toNotes } from './review';
import { type Draft, type Note, toReview, undecided } from './talk';

const file = (path: string, patch: string): ChangedFile => ({ path, status: 'modified', add: 1, del: 0, patch });
const before = [file('src/a.ts', '@@ -1,2 +1,4 @@\n a\n+one\n+two\n b'), file('src/b.ts', '@@ -1,1 +1,2 @@\n x\n+y')];
const raw: RawDraft = {
  comments: [
    { path: 'src/b.ts', line: 2, tag: 'Q', text: 'is `y` needed?', why: 'nothing reads it' },
    { path: 'src/a.ts', line: 3, tag: 'R', text: '[R] **two** breaks this!', why: 'w' },
    { path: 'src/a.ts', line: 90, tag: 'S', text: "let's reuse the helper", why: 'w' },
  ],
  dropped: [],
  unread: [],
};
const note = (over: Partial<Note>): Note => ({
  id: 'n',
  path: 'src/a.ts',
  line: 3,
  side: 'RIGHT',
  tag: 'S',
  text: 'x',
  ...over,
});

test('the tone rules hold even when Claude forgets them, but code is left alone', () => {
  expect(plain('[Q] **Bad** — this fails! See `!a — b!`')).toBe('Bad, this fails. See `!a — b!`');
});
test('comments are in screen order, and one outside the diff goes to the whole PR', () => {
  const notes = toNotes(raw, before, 'id');
  expect(notes.map((n) => [n.path, n.line, n.text])).toEqual([
    [null, 0, "`a.ts`: let's reuse the helper"],
    ['src/a.ts', 3, 'two breaks this.'],
    ['src/b.ts', 2, 'is `y` needed?'],
  ]);
  expect(suggested(notes)).toBe('REQUEST_CHANGES');
  expect(suggested([])).toBe('APPROVE');
});
test('nothing Claude drafted is posted until you keep it, and then only your comments are', () => {
  const d: Draft = { verdict: 'COMMENT', notes: toNotes(raw, before, 'id') };
  expect(undecided(d)).toHaveLength(3);
  expect(toReview(d, 'c', 'letters')).toMatchObject({ body: '', comments: [] });
  d.notes[1]!.keep = true;
  d.notes[2]!.keep = false;
  expect(toReview(d, 'c', 'letters')).toMatchObject({
    body: '',
    comments: [{ path: 'src/a.ts', line: 3, body: '[R] two breaks this.' }],
  });
  expect(toReview({ verdict: 'COMMENT', notes: [note({})] }, 'c', 'letters').body).toBe('');
});
test('after a push, fixed points go, the rest move, and your words stay', () => {
  const now = [file('src/a.ts', '@@ -1,2 +1,5 @@\n a\n+zero\n+one\n+two\n b')];
  const d: Draft = {
    verdict: 'COMMENT',
    commit: 'old',
    claude: { dropped: [], unread: 0 },
    notes: [
      note({ id: 'edited', by: 'claude', keep: true, text: 'my words' }),
      note({ id: 'fixed', by: 'claude', line: 2 }),
      note({ id: 'mine', text: 'own' }),
      note({ id: 'no', by: 'claude', keep: false }),
      note({ id: 'lost', path: 'src/b.ts', line: 2, text: 'why?' }),
    ],
  };
  const asked = toAsk(d);
  expect(asked.map((n) => n.id)).toEqual(['edited', 'fixed']);
  const { draft, fixed } = restand(
    d,
    asked,
    {
      verdicts: [
        { number: 1, holds: true, why: '', line: 0 },
        { number: 2, holds: false, why: 'gone', line: 0 },
      ],
    },
    before,
    now,
    'new',
  );
  expect(fixed).toBe(1);
  expect(draft.commit).toBe('new');
  expect(draft.notes.map((n) => [n.id, n.path, n.line, n.text])).toEqual([
    ['edited', 'src/a.ts', 4, 'my words'],
    ['mine', 'src/a.ts', 4, 'own'],
    ['no', 'src/a.ts', 4, 'x'],
    ['lost', null, 0, '`b.ts`: why?'],
  ]);
  expect(draft.claude!.dropped).toEqual([{ what: 'x', why: 'gone' }]);
});
test('learns from what you dropped and rewrote, not from what you kept or wrote', () => {
  const n = (over: Partial<Note>) => note({ by: 'claude', was: '[S] x', ...over });
  expect(
    lessons({
      verdict: 'COMMENT',
      notes: [n({ keep: true }), n({ keep: false }), n({ keep: true, text: 'y', tag: 'Q' }), n({}), note({})],
    }),
  ).toEqual(['Dropped: "[S] x"', 'Rewrote: "[S] x" to: "[Q] y"']);
});
