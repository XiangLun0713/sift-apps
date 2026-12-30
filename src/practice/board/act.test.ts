import { expect, test } from 'bun:test';
import { type KeyId, KEYS } from '../../keys';
import { begin, type Plain, press, wordsFor } from './act';

const pr = (title: string, risk: Plain['risk'] = 'low'): Plain => ({
  title,
  risk,
  author: 'kim',
  code: [
    ['', 'a'],
    ['-', 'b'],
    ['+', 'c'],
  ],
});
const PRS = [pr('one'), pr('two', 'high'), pr('three', null)];
const play = (ids: KeyId[], at = 0) => ids.reduce((s, id) => press(s, id, PRS), begin(at));

test('every key of Sift says what it does, and none of them throws', () => {
  for (const id of Object.keys(KEYS) as KeyId[]) {
    expect(wordsFor(id), id).not.toBe('');
    for (const at of [0, 1, 2]) expect(press(begin(at), id, PRS).says, id).not.toBe('');
  }
});

test('approving goes on to the next, says how long to hold, and undo puts it back', () => {
  const out = play(['nextPr', 'approve']);
  expect(out).toMatchObject({ at: 2, gone: { 1: 'approved' } });
  expect(out.says).toContain('1.5 seconds');
  expect(press(out, 'previousPr', PRS).at).toBe(0);
  expect(press(out, 'undo', PRS)).toMatchObject({ at: 1, gone: {} });
});

test('with all of them gone it stays where it is and goes on answering', () => {
  const all = play(['approve', 'snooze', 'approve']);
  expect(Object.keys(all.gone)).toHaveLength(3);
  expect(press(all, 'approve', PRS).says).toContain('Nothing is left');
  expect(press(all, 'nextPr', PRS).at).toBe(all.at);
});

test('lines stop at both ends, and a comment without one goes to the first change', () => {
  expect(play(['nextPlace', 'nextPlace', 'nextPlace']).line).toBe(2);
  expect(play(['previousPlace']).line).toBe(1);
  expect(play(['comment'])).toMatchObject({ line: 1, beside: 'comment' });
  expect(press(begin(0), 'comment', [{ ...PRS[0]!, code: [] }]).line).toBe(-1);
});
