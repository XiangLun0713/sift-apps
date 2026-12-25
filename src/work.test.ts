import { expect, test } from 'bun:test';
import { refFrom } from './api';
import type { Draft, Note } from './talk';
import { inOrder, marksOf } from './work';

test('saves go one at a time, and only the newest of what waits', async () => {
  const sent: string[] = [];
  const open: (() => void)[] = [];
  const save = inOrder<string>(
    (key, value) => {
      sent.push(`${key}=${value}`);
      return new Promise<void>((done) => open.push(done));
    },
    () => {},
  );
  const all = [save('a', '1'), save('a', '2'), save('a', '3'), save('b', '1')];
  expect(sent).toEqual(['a=1', 'b=1']);
  open[0]!();
  await Bun.sleep(0);
  expect(sent).toEqual(['a=1', 'b=1', 'a=3']);
  for (const done of open) done();
  await Promise.all(all);
});
test('a save that fails is told, and the next one still goes', async () => {
  const wrong: unknown[] = [];
  const sent: number[] = [];
  const save = inOrder<number>(
    async (_, value) => {
      sent.push(value);
      if (value === 1) throw 'disk full';
    },
    (e) => wrong.push(e),
  );
  await save('a', 1);
  await save('a', 2);
  expect([sent, wrong]).toEqual([[1, 2], ['disk full']]);
});
test('a posted review leaves marks of what you decided', () => {
  const note = (more: Partial<Note>): Note => ({
    id: 'n',
    path: 'a.ts',
    line: 1,
    side: 'RIGHT',
    tag: null,
    text: 'Same',
    by: 'claude',
    was: 'Same',
    ...more,
  });
  const d: Draft = {
    verdict: 'APPROVE',
    notes: [
      note({ keep: true }),
      note({ keep: false }),
      note({ keep: true, text: 'Other' }),
      note({}),
      note({ by: undefined, was: undefined }),
    ],
  };
  expect(marksOf(d).map((m) => m.what)).toEqual(['keep', 'drop', 'edit', 'approve']);
  expect(marksOf(d)[2]!.note).toEqual({ path: 'a.ts', was: 'Same', text: 'Other' });
  expect(marksOf({ verdict: 'COMMENT', notes: [] })).toEqual([]);
});
test('a PR is found again from its key', () => {
  expect(refFrom('acme/web.app#12')).toEqual({ owner: 'acme', repo: 'web.app', number: 12 });
  expect(() => refFrom('web#12')).toThrow();
});
