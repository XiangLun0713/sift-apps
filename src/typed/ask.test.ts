import { expect, test } from 'bun:test';
import { startChecker } from './ask';
import type { Answer, Question } from './worker';

/** A worker that answers only when told to. */
function made() {
  const on: Record<string, (e: unknown) => void> = {};
  const asked: Question[] = [];
  let gone = false;
  const worker = {
    addEventListener: (what: string, f: (e: unknown) => void) => {
      on[what] = f;
    },
    postMessage: (q: Question) => asked.push(q),
    terminate: () => {
      gone = true;
    },
  } as unknown as Worker;
  const answer = (said: Answer) => on.message!({ data: said });
  return { ...startChecker(worker), asked, answer, fall: () => on.error!({}), isGone: () => gone };
}

test('while one question runs only the newest waits, and an answer that is out of date is dropped', async () => {
  const { ask, asked, answer } = made();
  const all = ['a', 'b', 'c'].map((text) => ask('check', text));
  expect(asked.map((q) => q.args)).toEqual([['a']]);
  answer({ id: asked[0]!.id, said: 'about a' });
  expect(asked.map((q) => q.args)).toEqual([['a'], ['c']]);
  answer({ id: asked[1]!.id, said: 'about c' });
  // The same answer twice changes nothing.
  answer({ id: asked[1]!.id, said: 'again' });
  expect(await Promise.all(all as Promise<unknown>[])).toEqual([null, null, 'about c']);
});
test('questions of another kind do not wait for each other', () => {
  const { ask, asked } = made();
  void ask('check', 'a');
  void ask('tip', 'a', 0);
  expect(asked.map((q) => q.ask)).toEqual(['check', 'tip']);
});
test('a checker that stops says so to all that wait and to who asks later', async () => {
  const { ask, fall, stop, isGone } = made();
  const all = [ask('check', 'a'), ask('check', 'b')];
  fall();
  for (const one of [...all, ask('tip', 'a', 0)])
    await expect(one.then(null, (e: Error) => e.message)).resolves.toContain('The type checker stopped');
  stop();
  expect(isGone()).toBe(true);
});
test('a fault in one answer is an error of that question alone', async () => {
  const { ask, asked, answer } = made();
  const one = ask('check', 'a');
  answer({ id: asked[0]!.id, wrong: 'odd' });
  await expect(one).rejects.toThrow('odd');
  void ask('check', 'b');
  expect(asked).toHaveLength(2);
});

test('leaving stops it at once, but not before a save is done', async () => {
  const idle = made();
  void idle.ask('check', 'a');
  idle.stop();
  expect(idle.isGone()).toBe(true);
  const { ask, asked, answer, stop, isGone } = made();
  const one = ask('make', 'a', 0, 0) as Promise<unknown>;
  stop();
  expect(isGone()).toBe(false);
  answer({ id: asked[0]!.id, said: 'made' });
  expect(await one).toBe('made');
  expect(isGone()).toBe(true);
});
test('two saves right after each other are both done', async () => {
  const { ask, asked, answer } = made();
  const both = [ask('make', 'a', 0, 0), ask('make', 'b', 0, 0)] as Promise<unknown>[];
  expect(asked).toHaveLength(2);
  for (const q of asked) answer({ id: q.id, said: q.args[0] });
  expect(await Promise.all(both)).toEqual(['a', 'b']);
});
