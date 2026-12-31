import { expect, test } from './sift';
import { HEAD } from './world';

const note = (text: string) => ({ id: 'note1', path: null, line: 0, side: 'RIGHT', tag: null, text });
const old = {
  // From before PRs were stored with their owner.
  'web#13': { verdict: 'COMMENT', notes: [note('Written long ago')], commit: HEAD },
  'acme/web#11': { verdict: 'COMMENT', notes: [note('Written last week')], commit: HEAD },
};
const inWindow = () => localStorage.getItem('sift.drafts');

test('drafts from before the database all come over, once', async ({ sift, page }) => {
  // Only before the first start, as the script also runs when the page loads again.
  await page.addInitScript((text) => {
    if (!sessionStorage.getItem('begun')) localStorage.setItem('sift.drafts', text);
    sessionStorage.setItem('begun', 'yes');
  }, JSON.stringify(old));
  await sift.open();
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.review textarea')).toHaveValue('Written long ago');
  const [{ old: brought }] = (await sift.calls('bring_drafts')) as [{ old: object }];
  expect(brought).toEqual({ 'acme/web#13': old['web#13'], 'acme/web#11': old['acme/web#11'] });
  expect(await page.evaluate(inWindow)).toBeNull();

  await page.reload();
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.review textarea')).toHaveValue('Written long ago');
  expect(await sift.calls('bring_drafts')).toEqual([]);
});

test('old drafts that could not come over stay where they are, and Sift says so', async ({ sift, page }) => {
  await page.addInitScript((text) => localStorage.setItem('sift.drafts', text), JSON.stringify(old));
  await sift.open((w) => {
    w.fails.bring_drafts = 'disk full';
  });
  await expect(page.locator('body')).toContainText('Sift could not read your drafts');
  expect(await page.evaluate(inWindow)).toContain('Written long ago');
});

test('a draft that cannot be read is named, and the rest of Sift opens', async ({ sift, page }) => {
  await sift.open((w) => {
    w.answers.drafts = { drafts: { 'acme/web#11': old['acme/web#11'] }, unreadable: ['acme/web#13'] };
  });
  await expect(page.locator('body')).toContainText('Your draft of web #13 could not be read');
  await sift.pick('Change sign-in');
  await expect(sift.brief.locator('.review')).toHaveCount(0);
});

test('a draft that is not saved is told', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.save_draft = 'disk full';
  });
  await sift.pick('Change sign-in');
  await sift.press('c');
  await sift.type('Why?');
  await expect(page.locator('body')).toContainText('Your draft of web #13 is not saved');
});

test('a posted approval is marked with its commit, and one that was undone is not', async ({ sift }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.look();
  await sift.press('a');
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await sift.wait();
  expect(await sift.calls('mark')).toEqual([]);
  await sift.press('a');
  await sift.wait();
  await expect.poll(() => sift.calls('mark')).toHaveLength(1);
  expect((await sift.calls('mark'))[0]).toMatchObject({ commit: HEAD, marks: [{ what: 'approve', note: null }] });
});
