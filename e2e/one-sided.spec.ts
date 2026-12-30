import { expect, type Sift, test } from './sift';
import { file, many, type World } from './world';

/** A new file, one that is gone, and one with a line that changed. */
const three = (w: World) => {
  const { headRefOid } = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
  const gone = { ...file('src/gone.ts', []), status: 'removed', add: 0, del: 2 };
  w.files[`acme/web#13@${headRefOid}`] = [
    file('src/auth/token.ts', many(3, 't')),
    { ...gone, patch: '@@ -1,2 +0,0 @@\n-const before = 1;\n-const after = 2;' },
    {
      ...file('src/both.ts', []),
      add: 1,
      del: 1,
      patch: '@@ -1,2 +1,2 @@\n const same = 1;\n-const a = 2;\n+const a = 3;',
    },
  ];
};
const cell = (sift: Sift, words: string) => sift.diff.locator('.l2 > span:visible', { hasText: words });
/** How much of the width of the code a line has. */
const share = async (sift: Sift, words: string) => {
  const [line, code] = [await cell(sift, words).last().boundingBox(), await sift.diff.boundingBox()];
  return line!.width / code!.width;
};

test('a file with one side only has the whole width, and one that changed has both sides', async ({ sift }) => {
  await sift.start(three);
  await sift.pick('Change sign-in');
  expect(await share(sift, 'const t0')).toBeGreaterThan(0.8);
  expect(await share(sift, 'const before')).toBeGreaterThan(0.8);
  expect(await share(sift, 'const a = 3')).toBeLessThan(0.5);
  await expect(cell(sift, 'const same')).toHaveCount(2);
});

test('a line of a new file takes a comment on the new side, and one of a file that is gone on the old side', async ({
  sift,
}) => {
  await sift.start(three);
  await sift.pick('Change sign-in');
  await sift.diff.locator('i[data-line="2"][data-side="RIGHT"]:visible').first().click();
  await sift.type('Why two?');
  await sift.diff.locator('i[data-line="1"][data-side="LEFT"]:visible').first().click();
  await sift.type('Who used this?');
  await sift.send();
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  const [{ review }] = (await sift.calls('review')) as [{ review: { comments: unknown[] } }];
  expect(review.comments).toMatchObject([
    { path: 'src/auth/token.ts', line: 2, side: 'RIGHT' },
    { path: 'src/gone.ts', line: 1, side: 'LEFT' },
  ]);
});
