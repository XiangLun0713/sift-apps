import { laid, TITLE } from './laid';
import { expect, type Sift, test } from './sift';
import { thread, type World } from './world';

const LOGO = 'art/logo.png';
const file = (sift: Sift, name: string) =>
  sift.diff.locator('.f').filter({ has: sift.page.locator('.fh', { hasText: name }) });
const say = (sift: Sift, name: string) =>
  file(sift, name).getByRole('button', { name: `Comment on the whole file ${name}` });
/** The PR of the other tests, with a picture in it. */
function world(w: World) {
  laid(w);
  const [key] = Object.keys(w.files).filter((k) => k.startsWith('acme/web#41@'));
  w.files[key!]!.push({ path: LOGO, status: 'modified', add: 0, del: 0, patch: null });
}
async function open(sift: Sift, more: (w: World) => void = () => {}) {
  await sift.open((w) => {
    world(w);
    more(w);
  });
  await sift.pick(TITLE);
  await expect(say(sift, 'src/send.ts')).toBeVisible();
}

test('a comment on a file, also on a picture, is posted with the rest of the review', async ({ sift }) => {
  await open(sift);
  await say(sift, 'src/send.ts').click();
  const card = file(sift, 'src/send.ts').locator('.card');
  await expect(card).toContainText('whole file');
  await expect(card.locator('textarea')).toBeFocused();
  await expect(card.getByRole('button', { name: 'Suggest a change' })).toHaveCount(0);
  await sift.type('Does this belong here?');
  await say(sift, LOGO).click();
  await expect(file(sift, LOGO).locator('textarea')).toBeFocused();
  await sift.type('Still used?');
  await sift.press('Escape');
  await sift.brief.getByRole('button', { name: 'Preview' }).click();
  await expect(sift.page.getByRole('dialog')).toContainText(`${LOGO}, whole file`);
  await sift.press('Escape');
  await sift.press('Meta+Enter');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  expect((await sift.calls('review'))[0]!.review).toMatchObject({
    comments: [],
    files: [
      { path: 'src/send.ts', body: 'Does this belong here?' },
      { path: LOGO, body: 'Still used?' },
    ],
  });
});

test('from far down in a file you are taken to its comment, and a second press goes back to the same one', async ({
  sift,
}) => {
  await open(sift);
  await sift.diff.evaluate((e) => {
    e.style.maxHeight = '300px';
    e.scrollTop = 260;
  });
  await say(sift, 'src/send.ts').click();
  const box = file(sift, 'src/send.ts').locator('.card textarea');
  await expect(box).toBeInViewport();
  await sift.type('One');
  await say(sift, 'src/send.ts').click();
  await expect(box).toHaveCount(1);
  await expect(box).toBeFocused();
});

test('what others said about a file stands above its lines, and opens a file without any', async ({ sift }) => {
  await open(sift, (w) => {
    const pr = w.queue.queue.asked.find((p) => p.number === 41)!;
    const on = (id: string, path: string, text: string) => ({
      ...thread(id, path, 0, [['lee', text]]),
      ...{ line: null, subjectType: 'FILE' as const },
    });
    // The last one stood on a line that is gone, so nothing says it is about the file.
    pr.reviewThreads.nodes = [
      on('F1', 'src/send.ts', 'Split this file?'),
      on('F2', LOGO, 'Too heavy?'),
      { ...on('F3', 'src/cart.ts', 'Old'), subjectType: 'LINE' as const },
    ];
  });
  await expect(file(sift, LOGO)).toContainText('Too heavy?');
  await expect(file(sift, 'src/cart.ts')).not.toContainText('Old');
  const f = file(sift, 'src/send.ts');
  const [said, first] = [await f.locator('#F1').boundingBox(), await f.locator('.l2').first().boundingBox()];
  expect(said!.y).toBeLessThan(first!.y);
  await f.locator('#F1').getByRole('button', { name: 'Reply' }).click();
  await expect(f.locator('#F1 textarea')).toBeFocused();
});
