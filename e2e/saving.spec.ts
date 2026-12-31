import { expect, type Sift, test } from './sift';
import type { World } from './world';

const MINUTE = 60_000;
/** Opens Sift on a Mac that takes a minute to save, so that you are always faster. */
const slowly = (sift: Sift, change: (w: World) => void = () => {}) =>
  sift.open((w) => {
    w.slow.save_settings = MINUTE;
    change(w);
  });
const button = (sift: Sift, name: string) => sift.brief.getByRole('button', { name, exact: true });
/** What the file holds, which is not what was asked for until it is saved. */
const file = (sift: Sift) => sift.page.evaluate(() => window.__fake.world.settings);
/** Lets one save after another finish. */
const saved = async (sift: Sift, times: number, command = 'save_settings') => {
  for (let i = 1; i <= times; i++) {
    await expect.poll(async () => (await sift.calls(command)).length).toBeGreaterThanOrEqual(i);
    await sift.page.clock.fastForward(MINUTE);
  }
};

test('a sync time chosen before the last one is saved keeps both', async ({ sift }) => {
  await slowly(sift);
  await sift.settings('Sync and alerts');
  await button(sift, 'Weekdays').click();
  await button(sift, 'The same').click();
  await saved(sift, 2);
  await expect.poll(async () => (await file(sift)).sync).toMatchObject({ quick: { days: 'weekdays' }, away: null });
});

test('settings on other pages, chosen before the last one is saved, are all kept', async ({ sift }) => {
  await slowly(sift);
  await sift.settings('Comments');
  await button(sift, '[S]').click();
  await sift.settings('What your AI does');
  await sift.brief.getByLabel('About you').fill('A mobile engineer');
  await sift.brief.getByLabel('Language').fill('Malay');
  await sift.settings('Risk');
  await sift.brief
    .getByRole('button', { name: /^Remove / })
    .first()
    .click();
  await sift.settings('Repositories');
  const repo = sift.brief.getByRole('checkbox', { name: 'acme/web' });
  await expect(repo).toBeChecked();
  await repo.click();
  await button(sift, 'Save').click();
  await sift.settings('Sync and alerts');
  await button(sift, 'Weekdays').click();
  await saved(sift, 6);
  await expect
    .poll(() => file(sift))
    .toMatchObject({
      tags: 'letters',
      about: 'A mobile engineer',
      language: 'Malay',
      risk: { high: expect.any(Array) },
      sync: { quick: { days: 'weekdays' } },
    });
  expect((await file(sift)).repos).not.toContain('acme/web');
});

test('a choice that cannot be saved goes back to what is saved', async ({ sift }) => {
  await slowly(sift, (w) => {
    w.fails.save_settings = 'The disk is full';
  });
  await sift.settings('Comments');
  const before = sift.brief.locator('[aria-pressed="true"]');
  const was = (await before.textContent())!;
  await button(sift, '[S]').click();
  // It shows at once, not only when it is saved.
  await expect(before).toHaveText('[S]');
  await saved(sift, 1);
  await expect(sift.brief.getByRole('status')).toHaveText('The disk is full');
  await expect(before).toHaveText(was);
});

test('an AI you take the code away from never gets it back by a quick next choice', async ({ sift }) => {
  await sift.open((w) => {
    w.slow.save_door = MINUTE;
    w.doors.all = [
      { name: 'Codex', owners: ['acme', 'globex'], code: true, key: 'k', seen: null, kept: 0, dropped: 0 },
    ];
  });
  await sift.settings('Connections');
  await sift.brief.locator('details.conn > summary', { hasText: 'Codex' }).click();
  const ai = sift.brief.getByRole('region', { name: 'Let Codex look into Sift' });
  await ai.locator('summary').click();
  // A click and not `uncheck`, because that waits until the switch has changed.
  await ai.getByRole('checkbox', { name: 'Codex gets the code too' }).click();
  await ai.getByRole('checkbox', { name: 'Codex may read globex' }).click();
  await saved(sift, 2, 'save_door');
  await expect
    .poll(() => sift.page.evaluate(() => window.__fake.world.doors.all[0]))
    .toMatchObject({ owners: ['acme'], code: false });
  await expect(ai.getByRole('checkbox', { name: 'Codex gets the code too' })).not.toBeChecked();
});
