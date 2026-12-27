import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { file, pull } from '../../e2e/world';
import type { Question } from '../../src/api/questions';
import { toPr } from '../../src/model';
import type { Bag } from '../../src/phone/bag';
import { packPr } from '../../src/phone/pack';
import { readPr } from '../../src/phone/read';
import { nameOf } from '../../src/questions/stops';
import { RULES } from '../../src/risk';

/** A queue as the Mac packs it. The Swift tests read the same file, so neither side can change what is in it alone. */
const MADE = join(import.meta.dir, 'Core/Tests/SiftCoreTests/Made/bag.json');

const ask = (path: string, line: number, over: Partial<Question> = {}): Question => ({
  path,
  line,
  lines: 1,
  question: `Is line ${line} right?`,
  why: 'It decides who gets in.',
  comment: `Please look at line ${line}.`,
  ...over,
});
const prOf = (n: number, title: string, path: string, state = 'SUCCESS') => {
  const { pr, files } = pull(n, title, [file(path, ['one', 'two', 'three'])], {
    commits: { nodes: [{ commit: { statusCheckRollup: { state } } }] },
  });
  return toPr(pr, 'robin', files, RULES);
};

function made(): Bag {
  const open = prOf(13, 'Change sign-in', 'src/auth/token.ts');
  const read = (pr: ReturnType<typeof prOf>, allowed = true) => {
    const q = ask(pr.files![0]!.path, 2);
    const known = { me: 'robin', done: false, draft: undefined, fine: [nameOf(q)], questions: [q], guarded: false };
    return readPr(pr, { ...known, allowed })!;
  };
  const asked = [
    ask('src/auth/token.ts', 2, { unsure: 'Not sure about this one' }),
    ask('src/auth/token.ts', 3, { comment: '' }),
  ];
  return {
    at: 1_767_776_400,
    more: 1,
    prs: [packPr(open, asked, () => false)!],
    read: [
      read({ ...prOf(12, 'Add a long table', 'src/table.ts'), risk: 'medium' }),
      read({ ...prOf(14, 'Move the session store', 'src/auth/store.ts'), risk: 'high' }),
      read({ ...prOf(15, 'Round totals the same way', 'src/total.ts', 'PENDING'), risk: 'low' }),
    ],
  };
}

test('the app is tested with a queue as the Mac packs it now', async () => {
  // To make it again after a change: UPDATE=1 bun test phone/ios
  if (process.env.UPDATE) await Bun.write(MADE, `${JSON.stringify(made(), null, 2)}\n`);
  expect(await Bun.file(MADE).json()).toEqual(JSON.parse(JSON.stringify(made())));
});
