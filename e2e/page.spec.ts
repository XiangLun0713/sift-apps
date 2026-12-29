import { laid, TITLE } from './laid';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const readme = (sift: Sift) =>
  sift.diff.locator('.f').filter({ has: sift.page.locator('.fh', { hasText: 'README.md' }) });
const part = (sift: Sift, words: string) => readme(sift).locator('.mdp', { hasText: words });
async function open(sift: Sift, change: (w: World) => void = () => {}) {
  await sift.open((w) => {
    laid(w);
    change(w);
  });
  await sift.pick(TITLE);
  await sift.diff.locator('.fh', { hasText: '.md' }).scrollIntoViewIfNeeded();
}

test('a README opens as the page its reader gets, with what changed marked in it', async ({ sift, page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  await open(sift);
  await expect(readme(sift).getByRole('heading', { name: 'Orders' })).toBeVisible();
  const table = part(sift, 'tries');
  await expect(table.locator('del')).toHaveText('3');
  await expect(table.locator('ins')).toHaveText('5');
  // The words of the link are the same. Where it leads is not.
  const link = part(sift, 'the guide');
  await expect(link).toContainText('goes to old.example.com/guide shop.example.com/guide');
  await expect(link.getByRole('link')).toHaveAttribute('href', 'https://shop.example.com/guide');
  await expect(part(sift, 'ask kim')).toContainText('Not shown on GitHub');
  await expect(part(sift, 'A chart')).toContainText('picture, pictures.example.com');
  await expect(readme(sift).locator('img')).toHaveCount(0);
  await expect(part(sift, 'Never twice').locator('li.md-a')).toHaveText('Never twice');
  expect(asked.filter((u) => u.includes('example.com'))).toEqual([]);
});

test('its lines are one press away, for one part or for all of it', async ({ sift }) => {
  await open(sift);
  await part(sift, 'tries').getByRole('button', { name: 'Lines', exact: true }).click();
  await expect(part(sift, 'tries').locator('.md-src')).toHaveText('− | tries | 3 |+ | tries | 5 |');
  const ways = readme(sift).getByRole('group', { name: 'Show this document as' });
  await ways.getByRole('button', { name: 'Lines' }).click();
  await expect(readme(sift).locator('.l2').first()).toBeVisible();
  await expect(readme(sift).locator('.mdp')).toHaveCount(0);
  await ways.getByRole('button', { name: 'Page' }).click();
  await expect(part(sift, 'tries')).toBeVisible();
});

test('a comment on a part of the page goes to its lines', async ({ sift }) => {
  await open(sift);
  await part(sift, 'tries').getByRole('button', { name: 'Comment on the part at line 7' }).click();
  await expect(readme(sift).locator('.card')).toContainText('lines 7 to 10');
  await sift.type('Why five?');
  await sift.press('Meta+Enter');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect.poll(async () => (await sift.calls('review')).length).toBe(1);
  expect((await sift.calls('review'))[0]).toMatchObject({
    review: { comments: [{ path: 'README.md', start_line: 7, line: 10, side: 'RIGHT', body: 'Why five?' }] },
  });
});

test('going through the changes stops at the same places in the page and in its lines', async ({ sift }) => {
  await open(sift);
  const at = sift.diff.locator('.step .pos');
  await expect(part(sift, 'tries')).toBeVisible();
  const count = (await at.textContent())!;
  await readme(sift).getByRole('button', { name: 'Lines', exact: true }).first().click();
  await expect(at).toHaveText(count);
});

test('words you look for are found in the lines of a page', async ({ sift, page }) => {
  await open(sift);
  await expect(part(sift, 'tries')).toBeVisible();
  await sift.press('Meta+f');
  await sift.type('ask kim');
  await expect(page.locator('#finder')).toContainText('1 of 1');
  await expect(readme(sift).locator('.l2[data-now="16"]')).toBeInViewport();
});

test('HTML in a document can do nothing, and what is left out or hidden is said', async ({ sift, page }) => {
  await open(sift, (w) => {
    const text = [
      '# Start',
      '',
      '<div onclick="window.bad = 1" style="position:fixed">Press <b>here</b></div>',
      '',
      '<img src="x" onerror="window.bad = 1">',
      '',
      '<script>window.bad = 1</script>',
      '',
      '<iframe src="https://bad.example.com"></iframe>',
      '',
      '<p hidden>For machines only</p>',
      '',
      'See [shop.example.com](https://bad.example.com) and [this](javascript:bad) and a\u202eb.',
    ];
    const f = w.files[Object.keys(w.files).find((k) => k.startsWith('acme/web#41@'))!]!.find(
      (x) => x.path === 'README.md',
    )!;
    const patch = [`@@ -0,0 +1,${text.length} @@`, ...text.map((l) => `+${l}`)].join('\n');
    Object.assign(f, { status: 'added', add: text.length, del: 0, patch });
  });
  const f = readme(sift);
  await expect(f.getByText('Press here')).toBeVisible();
  await expect(f).toContainText('Left out: <script>');
  await expect(f).toContainText('Left out: <iframe>');
  await expect(f).toContainText('Hidden in the file For machines only');
  await expect(f.locator('.lies')).toContainText('but goes to bad.example.com');
  await expect(f.locator('.md-unseen')).toHaveText('turns the text around');
  await expect(f.locator('.page :is(script, iframe, img, [style], [onclick])')).toHaveCount(0);
  await expect(f.getByRole('link')).toHaveCount(1);
  expect(await page.evaluate(() => 'bad' in window)).toBe(false);
});

test('a file that does not fit its changes, or can not be read, shows its lines', async ({ sift }) => {
  await open(sift, (w) => {
    w.texts['README.md'] = 'Another text';
  });
  await expect(readme(sift).locator('.l2').first()).toBeVisible();
});

test('what is written for an AI stays as lines', async ({ sift }) => {
  await open(sift, (w) => {
    for (const files of Object.values(w.files)) for (const f of files) if (f.path === 'README.md') f.path = 'AGENTS.md';
  });
  const f = sift.diff.locator('.f', { hasText: 'AGENTS.md' });
  await f.locator('.fold').click();
  await expect(f.locator('.l2').first()).toBeVisible();
  await expect(f.getByRole('group')).toHaveCount(0);
});
