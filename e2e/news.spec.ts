import { releases } from '../src/news/read';
import { NOTES } from '../src/news/told/note';
import { expect, type Sift, test } from './sift';

const all = releases('src/news');
const [newest, before] = NOTES;
const gear = (sift: Sift) => sift.page.locator('#bar').getByRole('button', { name: 'Settings', exact: true });
const fresh = /See what's new/;
const open = async (sift: Sift) => {
  await sift.press('Meta+k');
  await sift.type('new');
  await sift.page.getByText("Settings: What's new").click();
  await expect(sift.brief.locator('h1')).toHaveText("What's new");
};

test('after an update the settings button has a mark, until you have read what is new', async ({ sift, page }) => {
  await sift.open();
  await expect(gear(sift)).toHaveAttribute('data-tip', fresh);
  // It never opens by itself.
  await expect(sift.brief.locator('h1')).not.toHaveText("What's new");
  await open(sift);
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
  await page.reload();
  await expect(gear(sift)).toBeVisible();
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
});

test('someone new has missed nothing, so there is no mark', async ({ sift, page }) => {
  await sift.open((w) => {
    w.settings.owners = [];
    w.settings.repos = null;
  });
  await page.getByLabel('acme/web').check();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#rows .row').first()).toBeVisible();
  await expect(gear(sift)).not.toHaveAttribute('data-tip', fresh);
});

const note = (sift: Sift, version: string) => sift.page.getByRole('article', { name: `Sift ${version}` });
const part = (sift: Sift, name: string) => sift.page.getByRole('region', { name, exact: true });
const version = (sift: Sift, name: string) =>
  sift.brief.getByRole('navigation', { name: 'Versions' }).getByRole('button', { name });

test('the newest note is open, and another version is one press away', async ({ sift }) => {
  await sift.open();
  await open(sift);
  await expect(version(sift, newest!.name)).toHaveAttribute('aria-current', 'true');
  await expect(note(sift, newest!.version).getByRole('heading', { level: 2 }).first()).toContainText(newest!.name);
  await version(sift, before!.name).click();
  await expect(note(sift, before!.version)).toBeVisible();
  await expect(note(sift, newest!.version)).toHaveCount(0);
  await expect(part(sift, `Why ${before!.name}?`)).toContainText(before!.why[0]);
});

test('its pictures come in your theme, over a blurred copy that has their place', async ({ sift, page }) => {
  let come = () => {};
  const wait = new Promise<void>((done) => (come = done));
  await page.route('**/told/*', async (route) => {
    await wait;
    await route.continue();
  });
  await sift.open();
  await open(sift);
  const first = note(sift, newest!.version).locator('img').first();
  await expect(first).toHaveAttribute('data-soon', '');
  const empty = await first.boundingBox();
  come();
  await expect(first).not.toHaveAttribute('data-soon');
  expect(await first.boundingBox()).toEqual(empty);
  await version(sift, 'Durum').click();
  await expect(part(sift, 'See less').locator('img').first()).toHaveAttribute('src', /-dark\.webp$/);
});

test('a part is reached from the list, and tried with the keyboard', async ({ sift, page }) => {
  await sift.open();
  await open(sift);
  // One that stays as it is, because the newest is another with each release.
  await version(sift, 'Durum').click();
  await expect(note(sift, '1.3')).toBeVisible();
  await sift.brief.getByRole('button', { name: 'See less' }).click();
  const see = part(sift, 'See less');
  await expect(see.getByRole('checkbox', { name: 'Clean' })).toBeInViewport();
  await see.getByRole('checkbox', { name: 'Focus' }).focus();
  await page.keyboard.press('Space');
  await expect(see).toContainText('one place at a time');
  await page.keyboard.press('Space');
  await expect(see).toContainText('Everything in sight');

  const compare = part(sift, 'Colour only where you need to read').getByRole('slider');
  await compare.focus();
  await page.keyboard.press('ArrowRight');
  await expect(compare).toHaveValue('51');
});

test('the undo in the note of 1.0 is only for trying', async ({ sift, page }) => {
  await sift.open();
  await open(sift);
  await version(sift, 'Atta').click();
  const calls = () => page.evaluate(() => window.__fake.calls.length);
  const undo = part(sift, 'Five seconds to change your mind');
  await undo.scrollIntoViewIfNeeded();
  const asked = await calls();
  await undo.getByRole('button', { name: 'Approve' }).click();
  await expect(undo).toContainText('5 seconds left');
  await undo.getByRole('button', { name: 'Undo' }).click();
  await expect(undo).toContainText('Nobody saw it');
  await undo.getByRole('button', { name: 'Approve' }).click();
  for (let left = 4; left; left--) {
    await page.clock.runFor(1000);
    await expect(undo).toContainText(`${left} second`);
  }
  await page.clock.runFor(1000);
  await expect(undo).toContainText('Sent.');
  expect(await calls()).toBe(asked);
});

test('every change of a version is one press away', async ({ sift }) => {
  await sift.open();
  await open(sift);
  const changes = sift.brief.locator('details li');
  await expect(changes.first()).toBeHidden();
  await sift.brief.getByText('Every change').click();
  // Right after a release there is nothing for the next one, so its own are counted too.
  const own = all.filter((r) => r.version === 'next' || r.version.startsWith(`${newest!.version}.`));
  await expect(changes).toHaveCount(own.flatMap((r) => r.entries).length);
  await expect(changes.first()).toBeVisible();
});

test('in a narrow window the note stands under its versions', async ({ sift, page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await sift.open();
  await open(sift);
  await expect(sift.brief.getByRole('article', { name: `Sift ${newest!.version}` })).toBeVisible();
  const wide = await sift.brief.evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test('at the foot of a note the older version is on the left and the newer one on the right', async ({ sift }) => {
  await sift.open();
  await open(sift);
  const foot = sift.page.locator('.n-onward');
  const middle = async (name: RegExp) => {
    const [all, one] = [await foot.boundingBox(), await foot.getByRole('button', { name }).boundingBox()];
    return (one!.x + one!.width / 2 - all!.x) / all!.width;
  };
  await expect(foot.getByRole('button')).toHaveCount(1);
  expect(await middle(/^Older/)).toBeLessThan(0.5);
  await foot.getByRole('button', { name: /^Older/ }).click();
  await expect(foot.getByRole('button')).toHaveCount(2);
  expect(await middle(/^Older/)).toBeLessThan(0.5);
  expect(await middle(/^Newer/)).toBeGreaterThan(0.5);
  for (const { version: v } of NOTES.slice(2)) {
    await foot.getByRole('button', { name: /^Older/ }).click();
    await expect(note(sift, v)).toBeVisible();
  }
  await expect(foot.getByRole('button')).toHaveCount(1);
  expect(await middle(/^Newer/)).toBeGreaterThan(0.5);
});

/** How the next note is when it arrives: how much of it shows, and how far its top is from the top of the column. */
const arrival = (sift: Sift) =>
  sift.page.evaluate(
    () =>
      new Promise<{ shows: number; off: number }>((done) => {
        const column = document.querySelector('#diff')!;
        new MutationObserver((_, watch) => {
          const e = column.querySelector('.told')!;
          watch.disconnect();
          done({ shows: Number(getComputedStyle(e).opacity), off: column.scrollTop });
        }).observe(column, { childList: true, subtree: true });
      }),
  );
const older = (sift: Sift) => sift.page.locator('.n-onward').getByRole('button', { name: /^Older/ });

test('from the end of a note the next one comes in softly at its top, and the keyboard goes along', async ({
  sift,
  page,
}) => {
  await sift.open();
  await open(sift);
  await older(sift).focus();
  expect(await page.locator('#diff').evaluate((e) => e.scrollTop)).toBeGreaterThan(1000);
  const came = arrival(sift);
  await sift.press('Enter');
  expect(await came).toEqual({ shows: 0, off: 0 });
  await expect(note(sift, before!.version)).toHaveCSS('opacity', '1');
  await expect(note(sift, before!.version)).toBeFocused();
  await expect(version(sift, before!.name)).toHaveAttribute('aria-current', 'true');
  // Two quick presses end at the last one, and going back to the same one leaves it as it was.
  await version(sift, 'Atta').evaluate((e: HTMLElement, name) => {
    e.click();
    [...e.parentElement!.children]
      .find((b) => b.textContent.includes(name))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }, before!.name);
  await expect(version(sift, before!.name)).toHaveAttribute('aria-current', 'true');
  await page.waitForFunction(() => !document.querySelector('.told')!.getAnimations().length);
  await expect(note(sift, before!.version)).toHaveCSS('opacity', '1');
});

test('with less movement the next note is simply there', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sift.open();
  await open(sift);
  await older(sift).scrollIntoViewIfNeeded();
  const came = arrival(sift);
  await older(sift).click();
  expect(await came).toEqual({ shows: 1, off: 0 });
});
