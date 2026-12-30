import { faults } from './faults';
import { expect, type Sift, test } from './sift';

const row = (sift: Sift, name: string) => sift.brief.locator(`[data-setting="${name}"]`);
const last = async (sift: Sift) => (await sift.calls('save_settings')).at(-1)?.next;

test('projects are found in every folder you name, and you choose between two copies', async ({ sift }) => {
  await sift.open((w) => {
    w.copies = { 'acme/web': ['~/code/web', '~/work/old/web'], 'globex/web': ['~/work/globex/web'] };
  });
  await sift.settings('Your projects');
  await expect(row(sift, '~/code')).toContainText('Holds 1 of your repositories');
  await expect(row(sift, 'globex/web')).toContainText('Not found');
  await expect(row(sift, 'acme/web').getByRole('combobox')).toHaveValue('~/code/web');

  await sift.brief.getByRole('textbox', { name: 'Another folder' }).fill('~/work');
  await sift.press('Enter');
  await expect(row(sift, '~/work')).toContainText('Holds 2 of your repositories');
  await expect(row(sift, 'globex/web')).not.toContainText('Not found');
  // Sift never picks one of two for you, and what is left to answer comes first.
  await expect(row(sift, 'acme/web')).toContainText('You have several copies');
  await expect(sift.brief.locator('.setrow').filter({ hasText: '/web' }).first()).toContainText('acme/web');
  await row(sift, 'acme/web').getByRole('combobox').selectOption('~/work/old/web');
  await expect
    .poll(() => last(sift))
    .toMatchObject({ code: '~/code', folders: ['~/work'], copies: { 'acme/web': '~/work/old/web' } });
  await expect(row(sift, 'acme/web')).not.toContainText('several');

  await sift.brief.getByRole('button', { name: 'Remove ~/code' }).click();
  await expect.poll(() => last(sift)).toMatchObject({ code: '~/work', folders: [] });
});

test('a folder that is wrong says so, and one repository can have its own', async ({ sift }) => {
  await sift.open((w) => {
    w.settings.code = '/nothing';
    w.copies = { 'acme/web': ['~/elsewhere/web'] };
  });
  await sift.settings('Your projects');
  await expect(row(sift, '/nothing')).toContainText('This folder cannot be read');
  const field = sift.brief.getByRole('textbox', { name: 'Folder of acme/web' });
  await field.fill('~/nowhere');
  await field.press('Enter');
  await expect(row(sift, 'acme/web')).toContainText('is not a copy of it');
  await row(sift, 'acme/web').getByRole('combobox').selectOption('Another folder');
  await field.fill('~/elsewhere/web');
  await field.press('Enter');
  await expect(row(sift, 'acme/web')).not.toContainText('is not a copy of it');
  // Left empty, Sift looks for itself again.
  await row(sift, 'acme/web').getByRole('combobox').selectOption('Another folder');
  await field.fill('');
  await field.press('Enter');
  await expect.poll(() => last(sift)).toMatchObject({ copies: {} });
});

test('a hand-over that finds no copy leads to where you say it', async ({ sift }) => {
  await sift.open((w) => {
    w.copies = {};
    w.fails.hand_off = 'Sift found no copy of web where your projects are';
  });
  await sift.press('Meta+2');
  await sift.pick('My ready change');
  await sift.press('h');
  await expect(sift.toast).toContainText('Sift found no copy of web');
  await sift.toast.getByRole('button', { name: 'Say where it is' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Your projects');
  await expect(sift.brief.getByRole('textbox', { name: 'Folder of acme/web' })).toBeFocused();
});

test('one copy in a folder that is too full waits for your word', async ({ sift }) => {
  await sift.open((w) => {
    w.full = ['~/code'];
    w.copies = { 'acme/web': ['~/code/\u202Eweb  x'] };
  });
  await sift.settings('Your projects');
  await expect(row(sift, '~/code')).toContainText('more than Sift looks through');
  await expect(row(sift, 'acme/web')).toContainText('There can be another copy');
  const choice = row(sift, 'acme/web').getByRole('combobox');
  await expect(choice).toHaveValue('');
  await expect(choice.locator('option').nth(1)).toHaveText('~/code/[U+202E]web x');
  // The folder is kept as it is, not as it is shown.
  await choice.selectOption({ index: 1 });
  await expect.poll(() => last(sift)).toMatchObject({ copies: { 'acme/web': '~/code/\u202Eweb  x' } });
  await expect(row(sift, 'acme/web')).not.toContainText('There can be another copy');
});

for (const width of [900, 1512])
  test(`it fits at ${width}`, async ({ sift, page }) => {
    await page.setViewportSize({ width, height: 800 });
    await sift.open((w) => {
      w.settings.folders = ['~/work', '/nothing/of/a/very/long/name/that/goes/on/and/on/and/on/for/ever'];
      w.copies = { 'acme/web': ['~/code/web', '~/work/a-long-name-of-a-folder/another-long-name/web'] };
    });
    await sift.settings('Your projects');
    await expect(row(sift, 'acme/web')).toContainText('several');
    expect(await faults(page)).toEqual([]);
  });
