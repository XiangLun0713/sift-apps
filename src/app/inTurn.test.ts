import { expect, test } from 'bun:test';
import { inTurn } from './inTurn';

test('only so many run at once, the one you are on is next, and a failed one gives its place up', async () => {
  const turns = inTurn(2);
  const began: string[] = [];
  const ends: Record<string, (ok: boolean) => void> = {};
  const all = Promise.allSettled(
    ['a', 'b', 'c', 'd', 'e'].map((key) =>
      turns.run(key, () => {
        began.push(key);
        return new Promise<string>((yes, no) => {
          ends[key] = (ok) => (ok ? yes(key) : no(new Error(key)));
        });
      }),
    ),
  );
  const end = async (key: string, ok = true) => {
    ends[key]!(ok);
    await Bun.sleep(0);
  };
  expect(began).toEqual(['a', 'b']);
  turns.first('d');
  await end('a', false);
  expect(began).toEqual(['a', 'b', 'd']);
  await end('b');
  await end('d');
  expect(began).toEqual(['a', 'b', 'd', 'c', 'e']);
  await end('c');
  await end('e');
  expect((await all).map((x) => x.status)).toEqual(['rejected', ...Array(4).fill('fulfilled')]);
});
