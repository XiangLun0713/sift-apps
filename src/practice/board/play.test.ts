import { expect, test } from 'bun:test';
import { KEYS } from '../../keys';
import { type Act, helps, isOut, isOver, start, type State, step } from './play';
import { PRS } from './prs';

const play = (acts: Act[], from = start(PRS, 5_000)) => acts.reduce<State>((s, a) => step(s, a, PRS), from);
const on: Act = { to: 'line', by: 1 };
/** Does what lights, until nothing does. */
function follow(s: State, seen: string[] = []): [State, string[]] {
  const id = helps(s, PRS);
  if (!id) return s.live === null ? [s, seen] : follow(step(s, 'sent', PRS), seen);
  if (seen.length > 40) throw new Error(`It goes round: ${seen.join(' ')}`);
  const act = { nextPlace: on, previousPlace: { to: 'line', by: -1 }, nextPr: { to: 'pr', by: 1 } }[id as string];
  return follow(step(s, (act as Act) ?? id, PRS), [...seen, id]);
}

test('the key that lights leads through all four, and never to approving what is wrong', () => {
  const [end, keys] = follow(start(PRS, 5_000));
  expect(isOver(end, PRS)).toBe(true);
  expect(end.done).toEqual({ 0: 'approved', 1: 'approved', 2: 'asked', 3: 'asked' });
  expect(keys).toContain('undo');
  for (const at of [2, 3])
    for (const line of [-1, 0, 1, 2, 3])
      expect(helps({ ...play([{ pr: at }]), line, undone: true }, PRS)).not.toBe('approve');
});

test('undo takes the approval back, also from another PR, and nothing has happened', () => {
  const out = play(['approve']);
  expect(isOut(out, 0)).toBe(true);
  const back = play([{ pr: 2 }, 'undo'], out);
  expect([back.at, back.live, back.done, isOut(back, 0)]).toEqual([0, null, {}, false]);
  expect(play(['undo']).says).toContain('nothing to take back');
});

test('an approval that is not taken back goes out, but never one that is wrong', () => {
  expect(play(['approve', 'sent'])).toMatchObject({ at: 1, done: { 0: 'approved' } });
  const wrong = play([{ pr: 3 }, 'approve', 'sent']);
  expect([wrong.at, wrong.done, wrong.live]).toEqual([3, {}, null]);
  expect(wrong.says).toContain('Too late');
});

test('only a comment on the wrong line mends it', () => {
  expect(play([{ pr: 2 }, 'comment']).done).toEqual({});
  expect(play([{ pr: 2 }, { line: 3 }, 'comment'])).toMatchObject({
    done: {},
    talk: ['Why this line?', expect.any(String)],
  });
  expect(play([{ pr: 2 }, { line: 2 }, 'comment'])).toMatchObject({
    done: { 2: 'asked' },
    talk: [PRS[2]!.fault!.ask, PRS[2]!.fault!.answer],
  });
  // It is out, so it has to come back first.
  expect(play([{ pr: 2 }, { line: 2 }, 'approve', 'comment']).done).toEqual({});
});

test('it stops at both ends, and one approval waits at a time', () => {
  expect(play([{ to: 'pr', by: -1 }]).at).toBe(0);
  expect(play([on, on, on, on]).line).toBe(2);
  expect(play(['approve', { pr: 1 }, 'approve'])).toMatchObject({ at: 1, live: 1, done: { 0: 'approved' } });
  // One that is wrong has to come back first.
  expect(play([{ pr: 3 }, 'approve', { pr: 0 }, 'approve'])).toMatchObject({ at: 0, live: 3, done: {} });
});

test('every key that a text names is one, and it says what is wrong where something is', () => {
  for (const { hi, code, fault } of PRS) {
    for (const [, id] of hi.matchAll(/\[(\w+)\]/g)) expect(Object.keys(KEYS)).toContain(id!);
    if (fault) expect(code[fault.line]![0]).toBe('+');
  }
});
