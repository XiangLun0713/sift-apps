import type { Page } from '@playwright/test';
import { type Quick, START, type Times, weekOf } from '../src/times/times';
import { expect, type Sift, test } from './sift';

const saved = async (sift: Sift) =>
  (await sift.calls('save_settings')).map((c) => (c.next as { sync: Times }).sync).at(-1)!;
const cell = (sift: Sift, name: string) => sift.brief.getByRole('gridcell', { name: `${name},` });
const edge = (sift: Sift, name: string) => sift.brief.locator('.hours th', { hasText: name });
const field = (sift: Sift) => sift.brief.getByLabel('Minutes for the picked hours');
const picked = (sift: Sift) => sift.brief.locator('[aria-selected="true"]');
const button = (sift: Sift, name: string) => sift.brief.getByRole('button', { name, exact: true });
const page = async (sift: Sift, custom = false) => {
  await sift.open();
  await sift.settings('Sync and alerts');
  if (custom) await button(sift, 'Custom').click();
};
/** Keys pressed before the app is there would reach nobody. */
const restart = async (tab: Page) => {
  await tab.reload();
  await expect(tab.locator('#rows .row').first()).toBeVisible();
};
/** The week with these minutes for some hours. */
const week = (minutes: number, counts: (day: number, hour: number) => boolean) =>
  weekOf(START).map((hours, day) => hours.map((m, hour) => (counts(day, hour) ? minutes : m)));

test('quick choices fill the week, and are there after a restart', async ({ sift, page: tab }) => {
  await page(sift);
  await expect(button(sift, 'Every day')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(sift, '1 hour')).toBeDisabled();
  // Each choice starts from the one that is saved, so each has to be there before the next.
  await button(sift, 'Weekdays').click();
  await expect(button(sift, 'Weekdays')).toHaveAttribute('aria-pressed', 'true');
  await sift.brief.getByLabel('From').selectOption('09:00');
  await expect(sift.brief.getByLabel('From')).toHaveValue('9');
  await sift.brief.getByLabel('To', { exact: true }).selectOption('18:00');
  await expect(button(sift, '1 hour')).toBeEnabled();
  await expect(sift.brief.getByLabel('To', { exact: true })).toHaveValue('18');
  await sift.brief.getByLabel('Minutes between checks').fill('10');
  await sift.press('Enter');
  await expect.poll(() => saved(sift)).toMatchObject({ quick: { every: 10 } });
  await button(sift, '1 hour').click();
  const quick: Quick = { on: true, days: 'weekdays', from: 9, to: 18, every: 10, rest: 60 };
  await expect.poll(() => saved(sift)).toEqual({ by: 'schedule', quick, week: weekOf(quick), away: 15, fresh: 5 });
  // A start after the end moves the end along.
  await sift.brief.getByLabel('From').selectOption('20:00');
  await expect(sift.brief.getByLabel('To', { exact: true })).toHaveValue('21');
  await restart(tab);
  await sift.settings('Sync and alerts');
  await expect(button(sift, 'Weekdays')).toHaveAttribute('aria-pressed', 'true');
  await expect(sift.brief.getByLabel('Minutes between checks')).toHaveValue('10');
});

test('Custom starts from the quick choice, and the way back brings your table along', async ({ sift }) => {
  await page(sift);
  await button(sift, 'Weekdays').click();
  const before = (await saved(sift)).week;
  await button(sift, 'Custom').click();
  await expect.poll(async () => (await saved(sift)).week).toEqual(before);
  await expect(cell(sift, 'Sat 10:00')).toHaveText('off');
  await cell(sift, 'Sat 10:00').click();
  await field(sift).fill('45');
  await field(sift).press('Enter');
  await expect(cell(sift, 'Sat 10:00')).toHaveText('45');
  await expect(cell(sift, 'Sat 10:00')).toBeFocused();
  const mine = (await saved(sift)).week;
  await button(sift, 'Quick').click();
  await expect.poll(async () => (await saved(sift)).week).toEqual(before);
  await button(sift, 'Custom').click();
  await button(sift, 'Bring back my last table').click();
  await expect.poll(async () => (await saved(sift)).week).toEqual(mine);
});

test('a drag, Shift and an edge pick hours, and one field sets them all', async ({ sift, page: tab }) => {
  await page(sift, true);
  await expect(field(sift)).toBeDisabled();
  await cell(sift, 'Mon 09:00').hover();
  await tab.mouse.down();
  await cell(sift, 'Tue 10:00').hover();
  await cell(sift, 'Wed 11:00').hover();
  await tab.mouse.up();
  // Without the button, the pointer picks nothing more.
  await cell(sift, 'Fri 13:00').hover();
  await expect(picked(sift)).toHaveCount(9);
  await expect(sift.brief.locator('.hourset')).toContainText('Mon to Wed, 09:00 to 12:00');
  await field(sift).fill('30');
  // What you typed belongs to the hours that were picked then.
  await cell(sift, 'Thu 01:00').click();
  await expect.poll(async () => (await saved(sift)).week).toEqual(week(30, (d, h) => d < 3 && h > 8 && h < 12));
  await cell(sift, 'Sat 03:00').click({ modifiers: ['Shift'] });
  await expect(picked(sift)).toHaveCount(9);
  await edge(sift, 'Sat').click();
  await expect(picked(sift)).toHaveCount(24);
  await edge(sift, 'Sun').click({ modifiers: ['Shift'] });
  await expect(picked(sift)).toHaveCount(48);
  await sift.brief.locator('.hourset').getByRole('button', { name: 'Off' }).click();
  await expect(cell(sift, 'Sun 23:00')).toHaveText('off');
  await edge(sift, '09:00').click();
  await expect(picked(sift)).toHaveCount(7);
  await expect(field(sift)).toHaveAttribute('placeholder', 'mixed');
  await edge(sift, 'All').click();
  await expect(picked(sift)).toHaveCount(168);
});

test('the whole table works with the keyboard, and no key goes to a PR', async ({ sift }) => {
  await page(sift, true);
  await field(sift).evaluate((e) =>
    (e.closest('.synctimes')!.querySelector('td[tabindex="0"]') as HTMLElement).focus(),
  );
  await expect(cell(sift, 'Mon 00:00')).toHaveAttribute('aria-selected', 'true');
  for (const key of ['ArrowDown', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowRight']) await sift.press(key);
  await expect(sift.brief.locator('.hourset')).toContainText('Tue to Wed, 01:00 to 03:00');
  // The first figure goes into the field at once. 1 and 2 are keys of Sift elsewhere.
  await sift.press('2');
  await sift.press('0');
  await expect(field(sift)).toHaveValue('20');
  await sift.press('Enter');
  await expect(cell(sift, 'Wed 02:00')).toBeFocused();
  await expect
    .poll(async () => (await saved(sift)).week)
    .toEqual(week(20, (d, h) => [1, 2].includes(d) && [1, 2].includes(h)));
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) await sift.press(key);
  await expect(edge(sift, 'Wed')).toBeFocused();
  await expect(picked(sift)).toHaveCount(24);
  await sift.press('Meta+a');
  await expect(picked(sift)).toHaveCount(168);
  await expect(sift.brief.locator('h1')).toHaveText('Sync and alerts');
});

test('wrong minutes are refused, and checking very often says what it costs', async ({ sift }) => {
  await page(sift);
  const every = sift.brief.getByLabel('Minutes between checks');
  await every.fill('721');
  await every.press('Enter');
  await expect(sift.brief.getByRole('status').last()).toContainText('“721” was not saved');
  await expect(every).toHaveValue('5');
  expect(await sift.calls('save_settings')).toEqual([]);
  await every.fill('1');
  await every.press('Enter');
  await expect(sift.brief).toContainText('about 9,300 points an hour');
  await every.fill('15');
  await every.press('Escape');
  await expect.poll(async () => (await saved(sift)).week[0]![0]).toBe(15);
});

test('out of sight has a time of its own, the same or none', async ({ sift }) => {
  await page(sift);
  const away = sift.brief.getByLabel('Minutes out of sight');
  const row = sift.brief.locator('[data-setting="Out of sight"]');
  await expect(away).toHaveValue('15');
  await away.fill('60');
  await away.press('Enter');
  await expect.poll(async () => (await saved(sift)).away).toBe(60);
  await row.getByRole('button', { name: 'The same' }).click();
  await expect(away).toBeDisabled();
  await expect.poll(async () => (await saved(sift)).away).toBeNull();
  await row.getByRole('button', { name: 'Off' }).click();
  await expect.poll(async () => (await saved(sift)).away).toBe(0);
  await row.getByRole('button', { name: 'Slower' }).click();
  await expect.poll(async () => (await saved(sift)).away).toBe(15);
});

const KINDS = ['On a schedule', 'When I come back', 'Off'];
const kind = (sift: Sift, name: string) =>
  sift.brief
    .locator('[data-setting="When Sift checks GitHub"] .seg')
    .first()
    .getByRole('button', { name, exact: true });
const chosen = async (sift: Sift, name: string) => {
  for (const k of KINDS) await expect(kind(sift, k)).toHaveAttribute('aria-pressed', String(k === name));
};
const choice = (sift: Sift) => sift.brief.locator('[data-setting="When Sift checks GitHub"]');
const away = (sift: Sift) => sift.brief.locator('[data-setting="Out of sight"]');

test('Sift checks on a schedule, when you come back or not by itself, and your own table waits', async ({
  sift,
  page: tab,
}) => {
  await page(sift, true);
  await chosen(sift, 'On a schedule');
  await cell(sift, 'Sat 10:00').click();
  await field(sift).fill('45');
  await field(sift).press('Enter');
  await expect(cell(sift, 'Sat 10:00')).toHaveText('45');
  const mine = await saved(sift);
  expect(mine).toMatchObject({ by: 'schedule', away: 15 });
  for (const [name, by, words] of [
    ['When I come back', 'back', 'Not within'],
    ['Off', 'off', 'Until then there are no alerts, and no AI reads anything new.'],
  ] as const) {
    await kind(sift, name).click();
    await chosen(sift, name);
    await expect(choice(sift)).toContainText(words);
    await expect(away(sift)).toHaveCount(0);
    await expect(sift.brief.locator('.hours')).toHaveCount(0);
    await expect.poll(() => saved(sift)).toEqual({ ...mine, by });
    await restart(tab);
    await sift.settings('Sync and alerts');
    await chosen(sift, name);
    await button(sift, 'Sync now').click();
    await expect.poll(async () => (await sift.calls('check_now')).length).toBe(1);
  }
  await kind(sift, 'On a schedule').click();
  await expect(cell(sift, 'Sat 10:00')).toHaveText('45');
  await expect(away(sift)).toBeVisible();
  await expect.poll(() => saved(sift)).toEqual(mine);
});

test('a week of Sift 1.1 with every hour off shows as Off, and a schedule starts from the quick choice', async ({
  sift,
}) => {
  const quick: Quick = { on: false, days: 'weekdays', from: 9, to: 18, every: 10, rest: 0 };
  await sift.open((w) => {
    const { sync } = w.settings;
    w.settings.sync = {
      ...sync,
      quick: { on: false, days: 'weekdays', from: 9, to: 18, every: 10, rest: 0 },
      week: sync.week.map((d) => d.map(() => 0)),
    };
  });
  await sift.settings('Sync and alerts');
  await chosen(sift, 'Off');
  await kind(sift, 'On a schedule').click();
  await expect(sift.brief.getByLabel('Minutes between checks')).toHaveValue('10');
  const on = { ...quick, on: true };
  await expect.poll(() => saved(sift)).toEqual({ by: 'schedule', quick: on, week: weekOf(on), away: 15, fresh: 5 });
});

test('a table that you empty stays until you leave the page, and then shows as Off', async ({ sift }) => {
  await page(sift, true);
  await edge(sift, 'All').click();
  await sift.brief.locator('.hourset').getByRole('button', { name: 'Off' }).click();
  await expect(cell(sift, 'Sun 23:00')).toHaveText('off');
  await expect(choice(sift)).toContainText('Sift checks only when you sync.');
  await expect(away(sift)).toHaveCount(0);
  await sift.settings('Risk');
  await sift.settings('Sync and alerts');
  await chosen(sift, 'Off');
});

test('the title bar says that checks are off, and never when the next one is', async ({ sift, page: tab }) => {
  const words = sift.page.getByRole('button', { name: 'Sync with GitHub' });
  const at = await tab.evaluate(() => new Date(2026, 0, 7, 10, 52).getTime());
  await tab.clock.setFixedTime(at + 3_600_000);
  await sift.open();
  const later = (to: { at: number | null; limited: boolean } | null) =>
    tab.evaluate(
      ([next, synced]) => {
        Object.assign(window.__fake.world.status, { later: next, synced_at: synced });
        window.__fake.fire('status');
      },
      [to, at / 1000] as const,
    );
  await later({ at: null, limited: false });
  await expect(words).toHaveText('Synced today 10:52, checks off');
  await expect(words).toHaveAttribute('data-tip', /Checks are off · Sync now/);
  await sift.settings('Sync and alerts');
  await expect(sift.brief.locator('[data-setting="Sync with GitHub"]')).toContainText(
    'Last: today 10:52. Checks are off.',
  );
  await later(null);
  await expect(words).toHaveText('Synced today 10:52');
  await expect(sift.brief.locator('[data-setting="Sync with GitHub"]')).toContainText('Last: today 10:52.');
});

test('over hours that are off, the title bar says when the next check is', async ({ sift, page: tab }) => {
  const words = sift.page.getByRole('button', { name: 'Sync with GitHub' });
  const [now, next] = await tab.evaluate(() => {
    const at = new Date(2026, 0, 8, 8).getTime() / 1000;
    return [new Date(2026, 0, 7, 20).getTime(), at];
  });
  await tab.clock.setFixedTime(now);
  await sift.open();
  await tab.clock.install({ time: now });
  await restart(tab);
  await expect(words).toContainText('Synced');
  await sift.news(() => {});
  await tab.evaluate((at) => {
    window.__fake.world.status.later = { at, limited: false };
    window.__fake.fire('status');
  }, next);
  await expect(words).toContainText('Next check Thu 08:00');
  await expect(words).toHaveAttribute('data-tip', /Synced .* · Sync now/);
  // After midnight it is today.
  await tab.clock.runFor('05:00:00');
  await expect(words).toContainText('Next check 08:00');
  // You can still ask.
  await words.click();
  expect(await sift.calls('check_now')).toHaveLength(1);
  await tab.evaluate((at) => {
    Object.assign(window.__fake.world.status, { later: null, synced_at: at });
    window.__fake.fire('changed');
  }, next);
  await expect(words).toContainText('Synced today 08:00');
  await tab.evaluate((at) => {
    const { status } = window.__fake.world;
    Object.assign(status, { later: { at: at + 1500, limited: true }, problem: 'gh: API rate limit exceeded' });
    window.__fake.fire('status');
  }, next);
  await expect(words).toContainText('Waiting until 08:25');
  await expect(words).toHaveAttribute('data-tip', /^GitHub was asked too often and says to wait · Sync failed/);
});

/** What sticks out of its column or its cell. */
const cut = (tab: Page) =>
  tab.evaluate(() =>
    ['#bar', '#brief', '.hours td', '.hours th', '.hourset', '.synctimes']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => `${e.id || e.className} ${e.textContent?.slice(0, 20)}`),
  );
test('nothing is cut off at the smallest window and any text size', async ({ sift, page: tab }) => {
  await tab.setViewportSize({ width: 1100, height: 640 });
  await sift.open((w) => {
    w.settings.sync = {
      by: 'schedule',
      quick: null,
      week: w.settings.sync.week.map((d) => d.map(() => 720)),
      away: 720,
      fresh: 720,
    };
    w.settings.sync.week[0]![0] = 1;
    w.status.later = { at: Date.parse('2026-01-12T08:00:00Z') / 1000, limited: true };
  });
  for (const size of [10, 13, 18]) {
    await tab.evaluate((s) => {
      localStorage.setItem('sift.text', String(s));
      sessionStorage.removeItem('fake.settings');
    }, size);
    await restart(tab);
    await sift.settings('Sync and alerts');
    await cell(sift, 'Mon 23:00').click();
    // The field and the days stay in sight, wherever you are in the table.
    await expect(edge(sift, 'Sun')).toBeInViewport();
    await expect(field(sift)).toBeInViewport();
    expect(await cut(tab), `custom at ${size}`).toEqual([]);
    await button(sift, 'Quick').click();
    await button(sift, 'Weekdays').click();
    expect(await cut(tab), `quick at ${size}`).toEqual([]);
    await kind(sift, 'Off').click();
    await tab.evaluate(() => {
      window.__fake.world.status.later = { at: null, limited: false };
      window.__fake.fire('status');
    });
    await expect(sift.page.locator('#bar .sync')).toContainText('checks off');
    expect(await cut(tab), `off at ${size}`).toEqual([]);
    await kind(sift, 'On a schedule').click();
  }
});

test('how long coming back waits after the last check is yours to choose', async ({ sift }) => {
  await page(sift);
  const minutes = sift.brief.getByLabel('Minutes after the last check');
  await expect(minutes).toHaveCount(0);
  await kind(sift, 'When I come back').click();
  await expect(minutes).toHaveValue('5');
  await minutes.fill('0');
  await minutes.press('Enter');
  await expect(minutes).toHaveValue('5');
  await minutes.fill('30');
  await minutes.press('Enter');
  await expect.poll(async () => (await saved(sift)).fresh).toBe(30);
  await expect(sift.brief.locator('aside')).toContainText('more than 30 minutes old');
});
