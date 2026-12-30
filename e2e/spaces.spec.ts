import type { Page } from '@playwright/test';
import type { PetNow } from '../src/api';
import { preset, toLine } from '../src/panels/layouts';
import { type Look, STARTERS } from '../src/pet/look';
import { fromCode, START, toCode } from '../src/spaces/code';
import { START as QUICK, type Times, weekOf } from '../src/times/times';
import { added } from './plugged';
import { expect, type Sift, test } from './sift';

const sheet = (sift: Sift) => sift.dialog('Workspaces');
const button = (sift: Sift, name: string | RegExp) => sheet(sift).getByRole('button', { name, exact: true });
const line = (sift: Sift, name: string) => sheet(sift).locator('.spacelist button', { hasText: name });
const nameBox = (sift: Sift) => sheet(sift).getByLabel('Name of the workspace');
const codeBox = (sift: Sift) => sheet(sift).getByLabel('Code of a workspace');
const inBar = (sift: Sift) => sift.page.locator('#bar').getByRole('button', { name: /^Workspace:/ });
const density = (page: Page) => page.locator('html').getAttribute('data-density');
const act = async (sift: Sift, what: string) => {
  await sift.press('Meta+k');
  await sift.type(what);
  await sift.page.locator('#pal .o', { hasText: what }).first().click();
};
/** Saves what is there now under a name, without these parts. */
const save = async (sift: Sift, name: string, without: string[] = []) => {
  await act(sift, 'Save as a workspace');
  await expect(nameBox(sift)).toBeFocused();
  for (const part of without) await sheet(sift).getByLabel(part).uncheck();
  await nameBox(sift).fill(name);
  await nameBox(sift).press('Enter');
  await expect(line(sift, name)).toHaveAttribute('aria-pressed', 'true');
  await sift.press('Escape');
  await expect(sheet(sift)).toHaveCount(0);
};
const goTo = async (sift: Sift, name: string) => {
  await inBar(sift).click();
  await sift.page.locator('#bar').getByRole('menuitemradio', { name }).click();
  await expect(sift.toast).toContainText(`${name} is on`);
};
const setTimes = async (sift: Sift, every: string) => {
  await sift.settings('Sync and alerts');
  await sift.brief.getByLabel('Minutes between checks').fill(every);
  await sift.press('Enter');
  await expect.poll(async () => (await file(sift)).sync.week[0]![0]).toBe(Number(every));
  await sift.press('Escape');
};
const file = (sift: Sift) =>
  sift.page.evaluate(() => window.__fake.world.settings) as unknown as Promise<
    Record<string, unknown> & { sync: Times }
  >;
const restart = async (page: Page) => {
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
};

test('with only one, nothing speaks of workspaces but the offer to save another', async ({ sift, page }) => {
  await sift.open();
  await expect(inBar(sift)).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/workspace/i);
  await sift.press('l');
  await expect(sift.dialog('Layout')).toContainText('Save as a workspace');
  await sift.press('Escape');
  await sift.press('Meta+k');
  await sift.type('workspace');
  await expect(page.locator('#pal .o', { hasText: /workspace/i })).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('space')))).toEqual([]);
});

test('a workspace holds layout, plugins, times, density and pet, and the way back is one press', async ({
  sift,
  page,
}) => {
  await added(sift.page);
  await sift.open();
  await sift.press('p');
  await expect(page.locator('.pet').first()).toBeVisible();
  await sift.pick('Change sign-in');
  const before = await file(sift);
  await save(sift, 'Night');
  await expect(inBar(sift)).toHaveText('Night');

  await sift.press('p');
  await sift.press('l');
  await sift.press('3');
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Compact' }).click();
  await sift.settings('Plugins');
  await sift.brief.getByLabel('Turn on Count files').check();
  await sift.press('Escape');
  await setTimes(sift, '45');
  await sift.pick('Change sign-in');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
  await expect(sift.brief.locator('.sec', { hasText: 'Count files' })).toHaveCount(1);

  await goTo(sift, 'Usual');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'middle');
  await expect(sift.brief.locator('.sec', { hasText: 'Count files' })).toHaveCount(0);
  await expect(page.locator('.pet').first()).toBeVisible();
  expect(await density(page)).toBe('comfortable');
  // Nothing but the times is another in the settings that Rust reads.
  await expect.poll(() => file(sift)).toEqual(before);
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');

  const saves = (await sift.calls('save_settings')).length;
  await sift.toast.getByRole('button', { name: 'Undo' }).click();
  await expect(inBar(sift)).toHaveText('Night');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
  await expect(page.locator('.pet')).toHaveCount(0);
  expect(await density(page)).toBe('compact');
  await expect.poll(async () => (await file(sift)).sync.week[0]![0]).toBe(45);
  expect((await sift.calls('save_settings')).length).toBe(saves + 1);

  await restart(page);
  await expect(inBar(sift)).toHaveText('Night');
  await expect(sift.panel('brief')).toHaveAttribute('data-place', 'right');
  expect(await density(page)).toBe('compact');
  // An older Sift looks here, and finds what is usual.
  expect(await page.evaluate(() => localStorage.getItem('sift.pet'))).toBe('true');
});

test('a switch is drawn in one step', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  await save(sift, 'Night');
  await sift.press('l');
  await sift.press('3');
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Compact' }).click();
  await sift.press('Escape');
  await inBar(sift).click();
  const seen = await page.evaluate(() => {
    const look = () =>
      `${document.documentElement.dataset.density} ${document.querySelector<HTMLElement>('[data-panel=brief]')!.dataset.place}`;
    const all = new Set([look()]);
    const o = new MutationObserver(() => all.add(look()));
    o.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    document.querySelector<HTMLElement>('#bar [role=menuitemradio]')!.click();
    return new Promise<string[]>((done) => {
      const port = new MessageChannel();
      let n = 0;
      port.port1.onmessage = () => {
        if (++n < 200) return port.port2.postMessage(0);
        o.disconnect();
        done([...all]);
      };
      port.port2.postMessage(0);
    });
  });
  expect(seen).toEqual(['compact right', 'comfortable middle']);
});

test('a part that is left out follows Usual, and the others are its own', async ({ sift, page }) => {
  await sift.open();
  await save(sift, 'Night', ['Density', 'Sync times']);
  await setTimes(sift, '20');
  await sift.settings('Appearance');
  await sift.brief.getByRole('button', { name: 'Compact' }).click();
  await sift.press('Escape');
  await sift.press('p');
  await goTo(sift, 'Usual');
  expect(await density(page)).toBe('compact');
  expect((await file(sift)).sync.week[0]![0]).toBe(20);
  await expect(page.locator('.pet')).toHaveCount(0);
  await act(sift, 'Change or share workspaces');
  await expect(line(sift, 'Night')).toContainText('As in Usual: Sync times, Density');
});

test('a half-written comment stays, and a held key approves nothing across a switch', async ({ sift, page }) => {
  await sift.open();
  await save(sift, 'Night');
  await sift.press('l');
  await sift.press('6');
  await goTo(sift, 'Usual');
  await sift.pick('Change sign-in');
  await sift.brief.getByRole('button', { name: 'Add a comment' }).click();
  await sift.type('Half a thought');
  await goTo(sift, 'Night');
  await expect(page.locator('#remarks textarea')).toHaveValue('Half a thought');
  await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');

  await page.locator('#toast button').focus();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await sift.look();
  await page.keyboard.down('a');
  await page.clock.runFor(900);
  await expect(sift.actions.locator('.filling')).toHaveCount(1);
  // Without the pointer, because letting go of that ends a hold too.
  await page.evaluate(() => document.querySelector<HTMLElement>('#toast button')!.click());
  await expect(inBar(sift)).toHaveText('Usual');
  await expect(sift.actions.locator('.filling')).toHaveCount(0);
  await page.clock.runFor(2_000);
  await page.keyboard.up('a');
  await sift.wait();
  expect(await sift.calls('review')).toEqual([]);
});

test('sync times that cannot be saved are said, and the ones shown are true', async ({ sift, page }) => {
  await sift.open();
  await save(sift, 'Night');
  await setTimes(sift, '45');
  // Long enough to reach under the title bar's menu, which has to stay in front of it.
  const why = 'The disk is full, so nothing more can be kept on this Mac until there is room on it again.';
  await page.evaluate((said) => (window.__fake.world.fails.save_settings = said), why);
  await goTo(sift, 'Usual');
  await expect(page.locator('#problem')).toContainText('The sync times of Usual could not be saved');
  await expect(page.locator('#problem')).toContainText('The disk is full');
  await sift.settings('Sync and alerts');
  await expect(sift.brief.getByLabel('Minutes between checks')).toHaveValue('45');
  await sift.press('Escape');
  // Usual still knows its own times, also after a visit to another one.
  await page.evaluate(() => delete window.__fake.world.fails.save_settings);
  await goTo(sift, 'Night');
  await goTo(sift, 'Usual');
  await expect.poll(async () => (await file(sift)).sync.week[0]![0]).toBe(5);
});

test('one is renamed, removed and put back, and you are in Usual meanwhile', async ({ sift }) => {
  await sift.open();
  await save(sift, 'Night');
  await sift.press('p');
  await act(sift, 'Change or share workspaces');
  await button(sift, 'Rename').click();
  await sift.type('Usual');
  await sift.press('Enter');
  // Two with one name could not be told apart.
  await expect(line(sift, 'Usual 2')).toBeFocused();
  await button(sift, 'Remove').click();
  await expect(sheet(sift)).toContainText('Usual 2 is removed. You are in Usual.');
  await expect(inBar(sift)).toHaveCount(0);
  await button(sift, 'Put Usual 2 back').click();
  await expect(line(sift, 'Usual 2')).toHaveAttribute('aria-pressed', 'true');
  await expect(line(sift, 'Usual 2')).toContainText('Kopi');
});

/** Your plugins, as if they were in the folder. */
const plugins = (page: Page, ...all: { name: string; code: string }[]) =>
  page.evaluate((kept) => sessionStorage.setItem('fake.plugins', JSON.stringify(kept)), all);
const isOn = (page: Page, key: string) =>
  page.evaluate((k) => {
    const { at } = JSON.parse(localStorage.getItem('sift.spaces')!);
    return JSON.parse(localStorage.getItem(at === 'usual' ? `sift.${k}` : `sift.space.${at}.${k}`)!);
  }, key);

test('one that is put back forgets a plugin whose file is gone', async ({ sift, page }) => {
  await sift.open();
  await plugins(page, { name: 'Mine', code: 'pr => []' }, { name: 'Other', code: 'pr => []' });
  await page.evaluate(() => localStorage.setItem('sift.plugins', '["Mine","Other"]'));
  await restart(page);
  await save(sift, 'Night');
  await act(sift, 'Change or share workspaces');
  await button(sift, 'Remove').click();
  // Another app took the file away, and Sift has not looked since.
  await plugins(page, { name: 'Other', code: 'pr => []' });
  await button(sift, 'Put Night back').click();
  await expect(line(sift, 'Night')).toHaveAttribute('aria-pressed', 'true');
  await expect(line(sift, 'Night')).toBeFocused();
  expect(await isOn(page, 'plugins')).toEqual(['Other']);
});

test('one that you removed can not be put back once your plugins are others', async ({ sift, page }) => {
  await sift.open();
  await plugins(page, { name: 'Mine', code: 'pr => []' });
  await page.evaluate(() => localStorage.setItem('sift.plugins', '["Mine"]'));
  await restart(page);
  await save(sift, 'Night');
  await act(sift, 'Change or share workspaces');
  await button(sift, 'Remove').click();
  // Sift reads the folder again when you come back to its window.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(button(sift, 'Put Night back')).toBeVisible();
  await plugins(page, { name: 'Mine', code: 'pr => [] // another' });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(button(sift, 'Put Night back')).toHaveCount(0);
});

const quick = { ...QUICK, every: 30 };
const late = toCode({
  name: 'Late',
  layout: { name: 'Mine', line: toLine({ ...preset('deep'), folded: ['left'] }), names: {} },
  plugins: { on: ['Count files', 'Never seen'], off: [], order: [] },
  sync: { by: 'schedule', quick, week: weekOf(quick), away: 60 },
  density: 'compact',
});

test('one from a code says what you do not have, changes nothing yet, and works without it', async ({ sift, page }) => {
  await added(sift.page);
  await sift.open();
  await act(sift, 'Save as a workspace');
  await button(sift, 'Add one from a code').click();
  await codeBox(sift).fill(late.slice(0, -9));
  await expect(sheet(sift)).toContainText('That is not the code of a workspace');
  await codeBox(sift).fill(late);
  const came = sheet(sift).locator('.came');
  await expect(came).toContainText('Turns on Count files');
  await expect(came).toContainText('You do not have Never seen');
  await expect(came).toContainText('GitHub is checked every 30 minutes');
  await button(sift, 'Add').click();
  await expect(line(sift, 'Late')).toHaveAttribute('aria-pressed', 'false');
  expect(await density(page)).toBe('comfortable');
  expect(await sift.calls('save_settings')).toEqual([]);
  await line(sift, 'Late').click();
  await expect(line(sift, 'Late')).toHaveAttribute('aria-pressed', 'true');
  expect(await density(page)).toBe('compact');

  await button(sift, 'Copy its code').click();
  const code = await sheet(sift).getByLabel('Code of this workspace').inputValue();
  expect(fromCode(code)).toMatchObject({ name: 'Late', density: 'compact', plugins: { on: ['Count files'] } });
  await sift.press('Escape');
  await sift.press('Escape');
  // A plugin of that name that comes later starts off.
  await page.evaluate(() =>
    sessionStorage.setItem('fake.plugins', JSON.stringify([{ name: 'Never seen', code: 'pr => []' }])),
  );
  await restart(page);
  await sift.settings('Plugins');
  await expect(sift.brief.getByLabel('Turn on Never seen')).not.toBeChecked();
});

test('a plugin that a code turns on works only where you let it', async ({ sift, page }) => {
  await added(sift.page);
  await sift.open();
  await page.evaluate(() => localStorage.setItem('sift.only', '{"Count files":["acme/web"]}'));
  await restart(page);
  await act(sift, 'Save as a workspace');
  await button(sift, 'Add one from a code').click();
  await codeBox(sift).fill(late);
  await button(sift, 'Add').click();
  await line(sift, 'Late').click();
  await expect(line(sift, 'Late')).toHaveAttribute('aria-pressed', 'true');
  expect(await isOn(page, 'plugins')).toEqual(['Count files']);
  expect(await isOn(page, 'only')).toEqual({ 'Count files': ['acme/web'] });
});

test('a code never holds a repository or the code of a plugin', async ({ sift, page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('fake.plugins')) return;
    sessionStorage.setItem('fake.plugins', JSON.stringify([{ name: 'Mine', code: 'pr => [{ secret: 1 }]' }]));
    localStorage.setItem('sift.plugins', '["Mine"]');
    localStorage.setItem('sift.only', '{"Mine":["acme/web"]}');
  });
  await sift.open();
  await sift.pick('Change sign-in');
  await sift.press('ArrowRight');
  await sift.choose('Comments', 'Right');
  expect(await page.evaluate(() => localStorage.getItem('sift.repo-layouts'))).toContain('acme/');
  await act(sift, 'Save as a workspace');
  await button(sift, 'Copy its code').click();
  const all = JSON.stringify(fromCode(await sheet(sift).getByLabel('Code of this workspace').inputValue()));
  expect(all).toContain('Mine');
  const plain = Buffer.from(
    (await sheet(sift).getByLabel('Code of this workspace').inputValue()).slice(START.length),
    'base64',
  ).toString();
  for (const text of [all, plain]) expect(text).not.toMatch(/acme|secret/);
});

test('with the keyboard alone: save, switch in the title bar, and Esc closes one thing at a time', async ({
  sift,
  page,
}) => {
  await sift.open();
  await sift.press('Meta+k');
  await sift.type('save as a work');
  await sift.press('Enter');
  await sift.type('Night');
  await sift.press('Enter');
  await expect(line(sift, 'Night')).toBeFocused();
  await sift.press('ArrowUp');
  await expect(line(sift, 'Usual')).toBeFocused();
  await sift.press('Enter');
  await expect(line(sift, 'Usual')).toHaveAttribute('aria-pressed', 'true');
  await button(sift, 'Save as a new one').focus();
  await sift.press('Enter');
  await expect(nameBox(sift)).toBeFocused();
  await sift.press('Escape');
  await expect(nameBox(sift)).toHaveCount(0);
  await sift.press('Escape');
  await expect(sheet(sift)).toHaveCount(0);
  await inBar(sift).focus();
  await sift.press('Enter');
  await expect(page.locator('#bar').getByRole('menuitemradio', { name: 'Usual' })).toBeFocused();
  await sift.press('ArrowDown');
  await sift.press('Enter');
  await expect(inBar(sift)).toHaveText('Night');
  await expect(inBar(sift)).toBeFocused();
});

const outside = async (sift: Sift) => {
  const pet = (await sift.calls('set_pet')).at(-1)?.pet as PetNow | null;
  return pet && [pet.look, ...(pet.others ?? [])].map((look) => (look as { name: string }).name);
};
test('each has its own pets, and they switch at once', async ({ sift, page }) => {
  await sift.open();
  await page.evaluate(() => {
    for (const [key, value] of Object.entries({ pet: true, 'pet.out': true, 'pets.along': [2, 2] }))
      localStorage.setItem(`sift.${key}`, JSON.stringify(value));
  });
  await page.reload();
  await expect.poll(() => outside(sift)).toEqual(['Kopi', 'Mochi', 'Mochi']);
  await save(sift, 'Night');
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'Send Mochi home' }).first().click();
  await expect.poll(() => outside(sift)).toEqual(['Kopi', 'Mochi']);
  await goTo(sift, 'Usual');
  await expect.poll(() => outside(sift)).toEqual(['Kopi', 'Mochi', 'Mochi']);
  await goTo(sift, 'Night');
  await expect.poll(() => outside(sift)).toEqual(['Kopi', 'Mochi']);
});

test('a pet that you removed does not make way for a new one in another workspace', async ({ sift, page }) => {
  await sift.open();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await sift.settings('Pet');
  await page.getByRole('button', { name: 'Make a copy' }).click();
  const more = sift.brief.getByRole('region', { name: 'More pets' });
  await more.getByRole('button', { name: 'Bring another' }).click();
  await more.getByRole('button', { name: 'Bring Kopi copy' }).click();
  await expect(more.getByRole('button', { name: 'Bring another' })).toBeFocused();
  await save(sift, 'Night');
  await sift.settings('Pet');
  await page.getByRole('button', { name: 'Remove Kopi copy' }).click();
  await restart(page);
  await sift.settings('Pet');
  await sift.brief.getByRole('button', { name: 'New pet' }).click();
  await expect.poll(() => outside(sift)).toEqual(['New pet']);
  await goTo(sift, 'Usual');
  await expect.poll(() => outside(sift)).toEqual(['Kopi']);
});

test('all pets of a shared one come, also two that you do not have and that share a name', async ({ sift }) => {
  const [kopi, mochi] = STARTERS as readonly Look[] as readonly [Look, Look];
  const red = { ...kopi, name: 'Momo', body: '#ff0000' } as Look;
  const blue = { ...kopi, name: 'Momo', body: '#0000ff' } as Look;
  const code = toCode({ name: 'Zoo', pets: { shown: true, out: true, looks: [red, blue, red, mochi] } });
  await sift.open();
  await save(sift, 'Night');
  await act(sift, 'Save as a workspace');
  await button(sift, 'Add one from a code').click();
  await codeBox(sift).fill(code);
  await button(sift, 'Add').click();
  await expect(line(sift, 'Zoo')).toBeVisible();
  await line(sift, 'Zoo').click();
  await expect.poll(() => outside(sift)).toEqual(['Momo', 'Momo 2', 'Momo', 'Mochi']);
});

test('one of the marketplace is added without going there', async ({ sift }) => {
  await sift.open((w) => {
    w.market.items = [
      {
        kind: 'workspaces',
        folder: 'late',
        files: {
          'item.json': JSON.stringify({ name: 'Late', line: 'For the evening.', owner: 'robin', icon: '🌙' }),
          'about.md': 'Calm.',
          'code.txt': toCode({
            ...fromCode(late)!,
            pets: { shown: true, out: false, looks: [] },
          }),
        },
      },
    ];
  });
  await sift.settings('Marketplace');
  await sift.brief.getByRole('button', { name: 'Add Late' }).click();
  await expect(sift.toast).toContainText('Late is added');
  await expect(inBar(sift)).toHaveText('Usual');
  await expect(sift.brief.getByRole('listitem').filter({ hasText: 'Late' })).toContainText('Installed');
  await sift.brief.locator('.what', { hasText: 'Late' }).click();
  await sift.diff.getByRole('button', { name: 'Choose it in Workspaces' }).click();
  await expect(line(sift, 'Late')).toContainText('From the marketplace');
});

for (const text of [10, 18])
  test(`the sheet and the title bar fit the smallest window at text size ${text}`, async ({ sift, page }) => {
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.addInitScript((t) => localStorage.setItem('sift.text', String(t)), text);
    await sift.open();
    await save(sift, 'W'.repeat(40));
    const fits = () =>
      page.evaluate(() => {
        const bar = document.querySelector('#bar')!;
        const parts = [...bar.querySelectorAll('.lights button, #find, .right .btn')].map((e) =>
          e.getBoundingClientRect(),
        );
        return parts.every((r, i) => r.right <= innerWidth && (!i || r.left >= parts[i - 1]!.right - 1));
      });
    expect(await fits()).toBe(true);
    await act(sift, 'Save as a workspace');
    await button(sift, 'Add one from a code').click();
    await codeBox(sift).fill(late);
    await expect(sheet(sift).locator('.came')).toContainText('You do not have');
    await button(sift, 'Add').scrollIntoViewIfNeeded();
    const [all, add] = [(await sheet(sift).boundingBox())!, (await button(sift, 'Add').boundingBox())!];
    expect(add.x + add.width).toBeLessThanOrEqual(all.x + all.width);
    expect(await sheet(sift).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    await sift.press('Escape');
    await sift.press('Escape');
    // Where the bar has no room, the way there is in its menu.
    await page.setViewportSize({ width: 720, height: 640 });
    await expect(inBar(sift)).toHaveCount(0);
    expect(await fits()).toBe(true);
    await page.locator('#bar').getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: /^Workspace:/ }).click();
    await expect(sheet(sift)).toBeVisible();
  });

test('a workspace has its own two looks, and one you make is there in all of them', async ({ sift, page }) => {
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const usual = 'rgb(13, 13, 14)';
  const pandan = 'rgb(18, 32, 26)';
  const tile = (name: string) => sift.brief.locator('.looks .tiles').getByRole('button', { name });
  await sift.open();
  await save(sift, 'Night');
  await sift.settings('Appearance');
  await tile('Pandan').click();
  expect(await ground()).toBe(pandan);
  await goTo(sift, 'Usual');
  expect(await ground()).toBe(usual);
  await sift.brief.getByRole('button', { name: 'Make your own' }).click();
  await sift.brief.getByRole('textbox', { name: 'Name of the look' }).fill('Sea');
  // One you are making stays when you go to another workspace.
  await goTo(sift, 'Night');
  await expect(sift.brief.getByRole('textbox', { name: 'Name of the look' })).toHaveValue('Sea');
  await goTo(sift, 'Usual');
  await sift.brief.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(tile('Sea')).toHaveAttribute('aria-pressed', 'true');
  await goTo(sift, 'Night');
  await expect(tile('Pandan')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile('Sea')).toBeVisible();
  await restart(page);
  expect(await ground()).toBe(pandan);
});

test('the looks of a workspace from a code are added once, and used when you go there', async ({ sift, page }) => {
  const look = (theme: 'light' | 'dark', win: string) => ({ name: 'Sea', for: theme, colours: { win } });
  const sea = toCode({ name: 'Sea', looks: { light: look('light', '#e0f0ff'), dark: look('dark', '#102030') } });
  await sift.open();
  await act(sift, 'Save as a workspace');
  for (const name of ['Sea', 'Sea 2']) {
    await button(sift, 'Add one from a code').click();
    await codeBox(sift).fill(sea);
    await expect(sheet(sift).locator('.came')).toContainText('Looks Sea and Sea');
    await button(sift, 'Add').click();
    await expect(sheet(sift).locator('.spacelist b', { hasText: name }).last()).toHaveText(name);
  }
  await sheet(sift).locator('.spacelist b', { hasText: 'Sea 2' }).click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(16, 32, 48)');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('sift.looks')!));
  expect(kept.own.map((l: { name: string }) => l.name)).toEqual(['Sea', 'Sea 2']);
  expect(kept.dark).toBe('white-sand-dark');
});
