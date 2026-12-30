import { expect, test } from 'bun:test';
import type { Question } from '../api/questions';
import type { Odd } from '../gaps/odd';
import { marked, type Note, undecided, written } from '../talk';
import { isYours, type Raised, toDoubts } from './doubts';
import { nameOf, wordingOf } from './stops';

const ask = (line: number, lines = 1, path = 'a.ts'): Question => ({
  ...{ path, line, lines, question: `about ${line}?`, why: 'w', comment: 'c' },
});
const note = (id: string, line: number, over: Partial<Note> = {}): Note => {
  const n: Note = { id, path: 'a.ts', line, side: 'RIGHT', tag: 'S', text: `say ${id}`, by: 'claude', ...over };
  return { ...n, was: marked(n) };
};
const short = (questions: Raised[], notes: Note[], gone: string[] = []) =>
  toDoubts(questions, notes, gone).map((d) => [d.id, d.draft?.id ?? '', d.answer]);

test('a comment joins the question whose lines it is on, and no other', () => {
  const all = [ask(10, 3), ask(20)];
  expect(short(all, [note('before', 9), note('last', 12), note('after', 13)])).toEqual([
    ['ask0', 'last', null],
    ['ask1', '', null],
    ['on-before', 'before', null],
    ['on-after', 'after', null],
  ]);
  expect(short([ask(10)], [note('other', 10, { path: 'b.ts' }), note('old', 10, { side: 'LEFT' })])).toHaveLength(3);
  expect(short([ask(10)], [note('wide', 14, { start: 8 })])).toEqual([['ask0', 'wide', null]]);
});

test('every drafted comment is there exactly once', () => {
  const notes = [note('a', 10), note('b', 10), note('c', 11), note('pr', 0, { path: null })];
  expect(short([ask(10, 2), ask(11)], notes)).toEqual([
    ['ask0', 'a', null],
    ['ask1', 'c', null],
    ['on-b', 'b', null],
    ['pr', 'pr', null],
  ]);
});

test('what you let go comes back when a comment is drafted on it, and not before', () => {
  const q = ask(10);
  expect(short([q], [], [nameOf(q)])).toEqual([['ask0', '', 'gone']]);
  expect(short([q], [note('a', 10)], [nameOf(q)])).toEqual([['ask0', 'a', null]]);
  expect(short([q], [note('a', 10, { keep: false, about: wordingOf(q) })], [nameOf(q)])).toEqual([
    ['ask0', 'a', 'gone'],
  ]);
});

test('what you told the author stands, and a later comment is a doubt of its own', () => {
  const q = ask(10);
  const told = note('told', 10, { keep: true, asks: nameOf(q) });
  expect(short([q], [told, note('later', 10)])).toEqual([
    ['ask0', '', 'told'],
    ['on-later', 'later', null],
  ]);
});

test('your own words answer it only once there are some, and then Claude is not counted', () => {
  const drafted = note('a', 10, { about: wordingOf(ask(10)) });
  const own = (text: string): Note => ({
    id: 'own',
    path: 'a.ts',
    line: 10,
    side: 'RIGHT',
    tag: null,
    text,
    asks: 'a',
  });
  const draft = (text: string) => ({ verdict: 'COMMENT' as const, notes: [drafted, own(text)] });
  expect(short([ask(10)], draft(' ').notes)).toEqual([['ask0', 'a', null]]);
  expect(undecided(draft(' '))).toHaveLength(1);
  expect(short([ask(10)], draft('mine').notes)).toEqual([['ask0', 'a', 'told']]);
  expect(undecided(draft('mine'))).toHaveLength(0);
  expect(written(draft('mine')).map((n) => n.id)).toEqual(['own']);
});

test('the name of a doubt stays when its words are changed', () => {
  const n = { ...note('a', 10), text: 'other words', keep: true };
  expect(toDoubts([], [n], [])[0]!.question).toBe('say a');
  expect(isYours(n)).toBe(true);
  expect(isYours(note('a', 10))).toBe(false);
});

test('an answer to a comment alone is none to a question that comes later', () => {
  const own: Note = { id: 'own', path: 'a.ts', line: 10, side: 'RIGHT', tag: null, text: 'mine', asks: 'a' };
  for (const [notes, answer] of [
    [[note('a', 10, { keep: false })], 'gone'],
    [[note('a', 10, { keep: true })], 'told'],
    [[note('a', 10), own], 'told'],
  ] as const) {
    expect(short([ask(10)], [...notes])).toEqual([
      ['ask0', '', null],
      ['on-a', 'a', answer],
    ]);
    const together = notes.map((n) => (n.by ? { ...n, about: wordingOf(ask(10)) } : n));
    expect(short([ask(10)], together)).toEqual([['ask0', 'a', answer]]);
  }
});

test('after a push, a comment you sent on is not asked twice, and one whose question is gone can still be let go', () => {
  const told = note('told', 11, { keep: true, asks: nameOf(ask(10)), about: 'other' });
  expect(short([ask(30)], [told])).toEqual([
    ['ask0', '', null],
    ['on-told', 'told', 'told'],
  ]);
  const moved = { ...ask(11), question: ask(10).question };
  expect(short([moved], [{ ...told, about: wordingOf(moved) }])).toEqual([['ask0', 'told', 'told']]);
});

test('a draft on old code joins no question about the new code', () => {
  expect(toDoubts([ask(10)], [note('a', 10)], [], true).map((d) => d.id)).toEqual(['ask0', 'on-a']);
});

const odd = { near: { text: '', line: 1 }, own: '', line: 10, missing: 'x' } as unknown as Odd;
test('what Claude says on the line of a rule is another thing, so neither answers the other', () => {
  expect(short([{ ...ask(10), odd }], [note('a', 10)])).toEqual([
    ['ask0', '', null],
    ['on-a', 'a', null],
  ]);
});

test('your comment to a question that a push moved still answers it, but only on its line', () => {
  const about = { question: 'the same?', why: 'w', comment: 'c' };
  const [before, now, other] = [10, 14, 30].map((line) => ({ ...ask(line), ...about, odd }));
  const told = { ...note('told', 14, { asks: nameOf(before!), about: wordingOf(before!) }), by: undefined };
  expect(short([now!, other!], [told])).toEqual([
    ['ask0', '', 'told'],
    ['ask1', '', null],
  ]);
  expect(toDoubts([now!], [told], [], true)[0]!.answer).toBe(null);
});
