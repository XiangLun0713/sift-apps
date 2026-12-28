import { expect, test } from 'bun:test';
import { follow, indent, newLine, outdent } from './edit';
import { makeHistory, type State } from './history';

/** The cursor is a |, and a choice stands between two. */
const read = (text: string): State => {
  const [from, last] = [text.indexOf('|'), text.lastIndexOf('|')];
  return { text: text.replaceAll('|', ''), from, to: last === from ? from : last - 1 };
};
const write = ({ text, from, to }: State) =>
  from === to
    ? `${text.slice(0, from)}|${text.slice(from)}`
    : `${text.slice(0, from)}|${text.slice(from, to)}|${text.slice(to)}`;

test('a new line starts where the last one does, and a step further after a bracket', () => {
  expect(write(newLine(read('  a;|')))).toBe('  a;\n  |');
  expect(write(newLine(read('  a => {|')))).toBe('  a => {\n    |');
  expect(write(newLine(read('  a => {|}')))).toBe('  a => {\n    |\n  }');
  expect(write(newLine(read('a|bc|d')))).toBe('a\n|d');
});
test('Tab and ⇧Tab move the line, or all that are chosen', () => {
  expect(write(indent(read('a|b')))).toBe('a  |b');
  expect(write(indent(read('a\n b|c\n\nd|')))).toBe('a\n   b|c\n\n  d|');
  expect(write(outdent(read('    ab|')))).toBe('  ab|');
  expect(write(outdent(read('  a|b\n\n    c|')))).toBe('a|b\n\n  c|');
  expect(write(outdent(read(' |a')))).toBe('|a');
  expect(write(outdent(read('|a')))).toBe('|a');
});
test('an error stays with its words while you type elsewhere, and goes when you change them', () => {
  const at = (from: number, to: number) => ({ from, to, text: 'wrong' });
  const was = 'aaa bbb ccc';
  expect(follow([at(0, 3), at(4, 7), at(8, 11)], was, 'aaa bXbb ccc')).toEqual([at(0, 3), at(9, 12)]);
  expect(follow([at(0, 3)], was, was)).toEqual([at(0, 3)]);
  expect(follow([at(4, 7)], was, 'ccc')).toEqual([]);
});
test('⌘Z goes back a word at a time, with the cursor where it was', () => {
  const s = (text: string): State => ({ text, from: text.length, to: text.length });
  const h = makeHistory({ text: '', from: 0, to: 0 });
  for (const t of ['a', 'ab']) h.add(s(t), s(t.slice(0, -1)), true);
  h.add(s('ab '), s('ab'), false);
  h.add(s('ab c'), s('ab '), true);
  expect(h.undo()?.text).toBe('ab ');
  expect(h.undo()).toEqual(s('ab'));
  expect(h.undo()?.text).toBe('');
  expect(h.undo()).toBeNull();
  expect(h.redo()?.text).toBe('ab');
  // Something new ends the way forward.
  h.add(s('abX'), s('ab'), true);
  expect(h.redo()).toBeNull();
  expect(h.undo()?.text).toBe('ab');
});
