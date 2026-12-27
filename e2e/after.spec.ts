import type { AfterState, By } from '../src/api';
import { expect, type Sift, test } from './sift';
import { HEAD, ME, pull, type World } from './world';

const at = (number: number) => ({ owner: 'acme', repo: 'web', number });
const by = (number: number, title: string): By => ({ pr: at(number), title, who: 'kim' });
const merged = (state: AfterState) => (w: World) => {
  w.merged = [
    {
      pr: at(19),
      title: 'Load photos sooner',
      base: 'main',
      commit: HEAD,
      at: '2026-01-07T07:00:00Z',
      state,
      revert: null,
    },
  ];
};
const checks = [{ name: 'unit', url: 'https://ci.example.com/1' }];
const broke = merged({ is: 'broke', checks, sure: true, with: [] });
const row = (sift: Sift) => sift.page.locator('#rows .row', { hasText: 'Load photos sooner' });
const write = async (sift: Sift) => {
  await sift.yours();
  await row(sift).click();
  await sift.actions.getByRole('button', { name: 'Write a revert' }).click();
};

test('a broken main shows the PR that broke it, and the check', async ({ sift }) => {
  await sift.open(broke);
  await sift.yours();
  await expect(row(sift)).toContainText('broke main');
  await row(sift).click();
  await expect(sift.brief).toContainText('passed on main right before this merge, and fails since');
  await sift.brief.getByRole('button', { name: 'Open its page' }).click();
  expect(await sift.calls('browse')).toEqual([{ url: 'https://ci.example.com/1' }]);
});

test('a main that was red before names who started it', async ({ sift }) => {
  await sift.open(merged({ is: 'before', checks, by: by(12, 'Add a long table') }));
  await sift.yours();
  await expect(row(sift)).toContainText('main was red before');
  await row(sift).click();
  await sift.brief.getByRole('button', { name: /Add a long table/ }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Add a long table');
});

test('the news from main arrives by itself', async ({ sift }) => {
  await sift.open(merged({ is: 'waiting', running: true }));
  await sift.yours();
  await expect(row(sift)).toContainText('checks running');
  await sift.news((w) => {
    w.merged[0]!.state = { is: 'green' };
  });
  await expect(row(sift)).toContainText('main is green');
});

test('a revert is opened only when you send it, after five seconds', async ({ sift }) => {
  await sift.open(broke);
  await write(sift);
  const sheet = sift.dialog('Write a revert');
  await expect(sheet.getByLabel('Title')).toHaveValue('Revert "Load photos sooner"');
  await sheet.getByLabel('Description').fill('Reverts acme/web#19. The photos stay empty.');
  await sift.press('Meta+Enter');
  await expect(sift.toast).toContainText('Opening a revert of web #19');
  expect(await sift.calls('revert')).toEqual([]);
  await sift.wait();
  await expect
    .poll(() => sift.calls('revert'))
    .toEqual([
      {
        pr: at(19),
        commit: HEAD,
        title: 'Revert "Load photos sooner"',
        body: 'Reverts acme/web#19. The photos stay empty.',
      },
    ]);
  await expect(sift.actions.getByRole('button', { name: 'Open the revert, #30' })).toBeVisible();
  expect(await sift.calls('review')).toEqual([]);
});

test('a revert that is undone or refused keeps your words', async ({ sift, page }) => {
  await sift.open((w) => {
    broke(w);
    w.fails.revert = 'gh: Pull request could not be reverted';
  });
  await write(sift);
  await sift.dialog('Write a revert').getByLabel('Title').fill('Take the photos out');
  await sift.press('Meta+Enter');
  await sift.press('Meta+z');
  await sift.wait();
  expect(await sift.calls('revert')).toEqual([]);
  await sift.actions.getByRole('button', { name: 'Write a revert' }).click();
  await expect(sift.dialog('Write a revert').getByLabel('Title')).toHaveValue('Take the photos out');
  await sift.press('Meta+Enter');
  await sift.wait();
  await expect(page.locator('#problem')).toContainText('could not be reverted');
  await expect(sift.actions.getByRole('button', { name: 'Write a revert' })).toBeEnabled();
});

test('an alert opens the PR, and what happened stands there', async ({ sift }) => {
  await sift.open((w) => {
    broke(w);
    const { pr, files } = pull(19, 'Load photos sooner', [], { state: 'MERGED', author: { login: ME } });
    w.answers.one = pr;
    w.files[`acme/web#19@${HEAD}`] = files;
    w.status.opened = at(19);
    w.status.opens = 1;
  });
  await expect(sift.brief.locator('h1')).toHaveText('Load photos sooner');
  const section = sift.brief.getByRole('button', { name: /^After the merge/ });
  await expect(section).toContainText('broke main');
  await section.click();
  await expect(sift.brief.getByRole('button', { name: 'Write a revert' })).toBeVisible();
});

test('one you stop following is gone, and the keyboard alone gets there', async ({ sift }) => {
  await sift.open(broke);
  await sift.press('Meta+k');
  await sift.type('after the merge');
  await sift.press('Enter');
  await expect(sift.brief.locator('h1')).toHaveText('Load photos sooner');
  for (const key of ['a', 'm', 's', 'd']) await sift.press(key);
  await sift.wait();
  for (const command of ['review', 'merge', 'revert']) expect(await sift.calls(command)).toEqual([]);
  await sift.actions.getByRole('button', { name: 'Stop following' }).click();
  await expect(row(sift)).toHaveCount(0);
});
