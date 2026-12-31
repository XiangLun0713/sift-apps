import { expect, type Sift, test } from './sift';
import { file, type World } from './world';

const both = (w: World) => {
  const { headRefOid } = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
  const patch =
    '@@ -1,4 +1,4 @@\n const same = 1;\n-const a = 2;\n-const b = 2;\n+const a = 3;\n+const b = 3;\n same();';
  w.files[`acme/web#13@${headRefOid}`] = [{ ...file('src/both.ts', []), add: 2, del: 2, patch }];
  w.questions.all = [2, 3].map((line) => ({
    ...{ path: 'src/both.ts', line, lines: 1, question: `Is line ${line} right?`, why: 'It went up.', comment: 'Why?' },
  }));
};
const words = (sift: Sift) => sift.diff.locator('.l2 > span:visible').allTextContents();
const TWO = ['const same = 1;', 'const same = 1;', 'const a = 2;', 'const a = 3;', 'const b = 2;', 'const b = 3;'];
const ONE = ['const same = 1;', 'const a = 2;', 'const b = 2;', 'const a = 3;', 'const b = 3;', 'same();'];

test('without room for two columns the old lines stand above the new, and with room again beside them', async ({
  sift,
  page,
}) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect.poll(() => words(sift)).toEqual([...TWO, 'same();', 'same();']);
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(() => words(sift)).toEqual(ONE);
  await page.setViewportSize({ width: 1500, height: 900 });
  await expect.poll(() => words(sift)).toEqual([...TWO, 'same();', 'same();']);
});

test('in one column a comment goes to the side of the line you pressed', async ({ sift, page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect.poll(() => words(sift)).toEqual(ONE);
  // The code may still be on its way to the first place, and a press on a line that moves counts for none.
  await expect(async () => {
    await sift.diff.locator('i[data-line="3"][data-side="LEFT"]:visible').click();
    await expect(page.locator('textarea:focus')).toHaveCount(1, { timeout: 500 });
  }).toPass();
  await sift.type('Who used this?');
  await sift.diff.locator('i[data-line="2"][data-side="RIGHT"]:visible').click();
  await sift.type('Why three?');
  await sift.send();
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  const [{ review }] = (await sift.calls('review')) as [{ review: { comments: unknown[] } }];
  expect(review.comments).toHaveLength(2);
  expect(review.comments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ line: 3, side: 'LEFT' }),
      expect.objectContaining({ line: 2, side: 'RIGHT' }),
    ]),
  );
});

test('which place this is stands there once', async ({ sift }) => {
  await sift.start(both);
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.whereat')).toHaveText('1 of 2 places');
  await expect(sift.diff.getByTitle('Next')).toBeVisible();
  await expect(sift.diff.locator('.pos')).toHaveCount(0);
  await sift.press('Meta+.');
  await expect(sift.diff.locator('.pos')).toHaveText(/ of 2$/);
});
