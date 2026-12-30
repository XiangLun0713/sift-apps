import { expect, type Sift, test } from './sift';
import type { World } from './world';

const pet = (sift: Sift) => sift.page.getByRole('region', { name: 'Pet' });
const body = (sift: Sift) => pet(sift).getByRole('button', { name: /^Ask \w+ what / });
const says = (sift: Sift) => pet(sift).getByRole('status');
const grip = (sift: Sift) => pet(sift).getByRole('button', { name: /^Move the window/ });
const SENDS =
  'review reply resolve say react apply_suggestion merge set_draft set_open edit_save update_branch hand_off save_draft'.split(
    ' ',
  );
/** Shows the pet once the queue is there, so what stands in it is not news. */
async function show(sift: Sift) {
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await expect(body(sift)).toBeVisible();
}
async function openPage(sift: Sift) {
  await sift.page.locator('#strip').getByRole('button', { name: 'Pet' }).click();
  await expect(sift.brief.locator('h1')).toHaveText('Pet');
}
/** On its page: it stays put, because a press waits until what it presses stands still. */
async function stay(sift: Sift) {
  await sift.brief.getByRole('button', { name: 'Stays put' }).click();
  await expect(pet(sift).locator('.pet')).toHaveAttribute('data-does', /sit|sleep/);
}
const failing = (w: World) => {
  w.queue.queue.mine[1]!.isDraft = false;
  w.queue.queue.mine[1]!.commits.nodes[0]!.commit.statusCheckRollup = { state: 'FAILURE' };
};
const lessRisk = (w: World) => {
  const [first] = w.queue.queue.asked;
  w.queue.queue.asked.push({ ...first!, number: 31, title: 'Rename a label', url: first!.url.replace('11', '31') });
  w.files[`acme/web#31@${first!.headRefOid}`] = w.files[`acme/web#11@${first!.headRefOid}`]!;
};

test('there is no pet until you ask for one, and it is there again after a restart', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await expect(pet(sift)).toHaveCount(0);
  await sift.press('p');
  await expect(says(sift)).toHaveText('Press me to hear what to do first.');
  await page.reload();
  await expect(body(sift)).toBeVisible();
  await sift.press('p');
  await expect(pet(sift)).toHaveCount(0);
  await page.reload();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await expect(pet(sift)).toHaveCount(0);
});

test('it stands above the foot of the list, and the rows stay above it', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  const [rows, win, strip] = await Promise.all(
    [page.locator('#rows'), pet(sift), page.locator('#strip')].map(async (l) => (await l.boundingBox())!),
  );
  expect(Math.abs(rows!.y + rows!.height - win!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(win!.y + win!.height - strip!.y)).toBeLessThanOrEqual(1);
});

test('asked what to do first, it names a PR and opens it, with the keyboard alone', async ({ sift }) => {
  await sift.open();
  await show(sift);
  await body(sift).focus();
  await sift.press('Enter');
  await expect(says(sift)).toHaveText(/^Start with web #\d+ by \w+\. It takes about /);
  const n = (await says(sift).textContent())!.match(/#(\d+)/)![1]!;
  await pet(sift).getByRole('button', { name: 'Open it' }).focus();
  await sift.press('Enter');
  await expect(sift.brief.locator('.meta').first()).toContainText(`#${n}`);
  await expect(says(sift)).toHaveText('Press me to hear what to do first.');
});

test('it speaks when someone needs you, and what it said goes once you have decided', async ({ sift }) => {
  await sift.open();
  await show(sift);
  await sift.press('Escape');
  await sift.news(lessRisk);
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  await sift.pick('Rename a label');
  await sift.allSeen();
  await sift.press('a');
  await expect(says(sift)).toHaveText('Press me to hear what to do first.');
  await sift.press('Escape');
  await sift.news(failing);
  await expect(says(sift)).toHaveText('Your web #22: fix the failed checks.');
});

test('what you opened or closed is not said again while nothing changed, also after a restart', async ({
  sift,
  page,
}) => {
  const row = page.locator('#rows .row', { hasText: 'My draft' });
  /** The checks are at another point, and Sift has seen it. */
  const run = async (state: string, step: string) => {
    await page.evaluate((s) => {
      const [, draft] = window.__fake.world.queue.queue.mine;
      draft!.commits.nodes[0]!.commit.statusCheckRollup = { state: s };
      window.__fake.fire('changed');
    }, state);
    await expect(row).toContainText(step);
  };
  await sift.open((w) => {
    w.queue.queue.mine[1]!.commits.nodes[0]!.commit.statusCheckRollup = { state: 'PENDING' };
  });
  await show(sift);
  await sift.yours();
  await run('SUCCESS', 'Mark it ready for review');
  await expect(says(sift)).toHaveText('Your web #22: mark it ready for review.');
  await pet(sift).getByRole('button', { name: 'Open it' }).click();
  /** What it says stays there, so anything about the round before would show by the end of the next. */
  const again = async () => {
    await run('PENDING', 'Checks are running');
    await run('SUCCESS', 'Mark it ready for review');
    await run('PENDING', 'Checks are running');
    await expect(says(sift)).not.toContainText('web #22');
  };
  await again();
  await page.reload();
  await expect(body(sift)).toBeVisible();
  await sift.yours();
  await again();
  await run('FAILURE', 'Fix the failed checks');
  await expect(says(sift)).toHaveText('Your web #22: fix the failed checks.');
});

test('news can be a number on the pet, or nothing at all', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  await openPage(sift);
  await stay(sift);
  const level = (kind: string) => sift.brief.locator('.setrow', { hasText: kind });
  await level('Someone needs your review').getByRole('button', { name: 'Count' }).click();
  await level('Your own work needs you').getByRole('button', { name: 'Ignore' }).click();
  await sift.brief.locator('.setrow', { hasText: 'Its window' }).getByRole('button', { name: 'Floating' }).click();
  await sift.news(failing);
  await sift.news(lessRisk);
  await expect(body(sift).locator('b')).toHaveText('1');
  await expect(says(sift)).toHaveText('Press me to hear what changed.');
  await pet(sift).getByRole('button', { name: 'What changed?' }).click();
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  await expect(body(sift).locator('b')).toHaveCount(0);
  // The same with a press on the pet, which is all there is at the foot of the list.
  await sift.press('Escape');
  const row = page.locator('#rows .row', { hasText: 'Rename a label' });
  await expect(row).toBeVisible();
  await sift.news((w) => {
    w.queue.queue.asked = w.queue.queue.asked.filter((p) => p.number !== 31);
  });
  // Sift must have seen it go, or its return is no news.
  await expect(row).toHaveCount(0);
  await sift.news(lessRisk);
  await expect(row).toBeVisible();
  await body(sift).click();
  await expect(says(sift)).toHaveText('kim needs your review of web #31.');
  await expect(body(sift).locator('b')).toHaveCount(0);
  await page.reload();
  await openPage(sift);
  await expect(level('Your own work needs you').getByRole('button', { name: 'Ignore' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('it cannot approve, post or merge, and says so', async ({ sift }) => {
  await sift.open();
  await show(sift);
  await openPage(sift);
  await stay(sift);
  await sift.brief.getByRole('button', { name: 'Floating' }).click();
  await sift.press('Escape');
  await sift.pick('Tidy the docs');
  for (const name of ['What first?', 'What changed?', 'Approve it'])
    await pet(sift).getByRole('button', { name }).click();
  await expect(says(sift)).toHaveText('No. That one is always yours.');
  await body(sift).click();
  await sift.wait();
  for (const command of SENDS) expect(await sift.calls(command), command).toEqual([]);
});

test('its window goes to every column with the keyboard, floats, and keeps its place', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  const title = await sift.brief.locator('h1').textContent();
  const inside = (column: string) => page.locator(`${column} > .petw`);
  await grip(sift).focus();
  for (const column of ['#mid', '#code']) {
    await sift.press('ArrowRight');
    await expect(inside(column)).toBeVisible();
    await expect(grip(sift)).toBeFocused();
  }
  await sift.press('ArrowUp');
  await expect(pet(sift)).toHaveClass(/float/);
  await expect(grip(sift)).toBeFocused();
  const from = (await pet(sift).boundingBox())!;
  await sift.press('ArrowLeft');
  await expect.poll(async () => (await pet(sift).boundingBox())!.x).toBeCloseTo(from.x - 24, 0);
  // The arrows moved the window, and nothing else.
  await expect(sift.brief.locator('h1')).toHaveText(title!);
  await page.reload();
  await expect.poll(async () => (await pet(sift).boundingBox())?.x).toBeCloseTo(from.x - 24, 0);
});

test('its window is dragged out of the list, and into a column', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  const g = (await grip(sift).boundingBox())!;
  await page.mouse.move(g.x + 20, g.y + 8);
  await page.mouse.down();
  await page.mouse.move(900, 300, { steps: 4 });
  await page.mouse.up();
  await expect(pet(sift)).toHaveClass(/float/);
  const f = (await grip(sift).boundingBox())!;
  expect(f.x).toBeGreaterThan(800);
  await page.mouse.move(f.x + 20, f.y + 8);
  await page.mouse.down();
  await page.mouse.move(500, 850, { steps: 4 });
  await expect(page.locator('.petdrop')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('#mid > .petw')).toBeVisible();
  await expect(page.locator('.petdrop')).toHaveCount(0);
});

test('where its column is hidden it floats, and it goes back by itself', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  await sift.press('\\');
  await expect(pet(sift)).toHaveClass(/float/);
  await sift.press('\\');
  await expect(page.locator('#list > .petw')).toBeVisible();
});

test('it walks inside its room, and can be picked up and thrown', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  // It keeps still beside a PR that waits for you.
  await sift.press('Escape');
  const room = (await pet(sift).locator('.petroom').boundingBox())!;
  const seen = new Set<number>();
  for (let i = 0; i < 80; i++) {
    await page.clock.runFor(500);
    const b = (await pet(sift).locator('.pet').boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(room.x - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(room.x + room.width + 1);
    seen.add(Math.round(b.x));
  }
  expect(seen.size).toBeGreaterThan(3);
  // WebKit moves it, and that goes on while the clock of the test stands still. So it is picked up while it rests.
  while (!/sit|sleep/.test((await pet(sift).locator('.pet').getAttribute('data-does'))!)) await page.clock.runFor(200);
  const b = (await pet(sift).locator('.pet').boundingBox())!;
  await page.mouse.move(b.x + 40, b.y + 30);
  await page.mouse.down();
  await page.mouse.move(b.x + 60, b.y - 10, { steps: 3 });
  await expect(pet(sift).locator('.pet')).toHaveAttribute('data-does', 'held');
  await page.mouse.up();
  await page.clock.runFor(2_000);
  await expect(pet(sift).locator('.pet')).not.toHaveAttribute('data-does', /held|air/);
  // Picking it up was no question.
  await expect(says(sift)).toHaveText('Press me to hear what to do first.');
});

test('with less motion it stands still, and still speaks', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sift.open();
  await show(sift);
  const place = () => pet(sift).locator('.pet').getAttribute('style');
  const before = await place();
  await page.clock.runFor(60_000);
  expect(await place()).toBe(before);
  await body(sift).click();
  await expect(says(sift)).toContainText('Start with');
  await page.clock.runFor(5_000);
  expect(await place()).toBe(before);
  const moving = () => pet(sift).evaluate((e) => e.getAnimations({ subtree: true }).length);
  expect(await moving()).toBe(0);
});

test('nothing in its window or on its page is cut off, at every text size, in light and dark', async ({
  sift,
  page,
}) => {
  await sift.open();
  await show(sift);
  for (const [size, theme] of [
    [10, 'light'],
    [18, 'dark'],
  ] as const) {
    await page.evaluate(
      ([s, t]) => {
        localStorage.setItem('sift.text', String(s));
        localStorage.setItem('sift.theme', JSON.stringify(t));
      },
      [size, theme] as const,
    );
    await page.reload();
    await openPage(sift);
    await stay(sift);
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    expect(await sift.brief.evaluate(wide)).toBe(0);
    await body(sift).click();
    await expect(says(sift)).toContainText('Start with');
    const talk = pet(sift).locator('.pettalk');
    expect(await talk.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  }
});

const art = (sift: Sift) => pet(sift).locator('.pet .petart');
async function chooseNew(sift: Sift) {
  await openPage(sift);
  await sift.brief.getByRole('button', { name: 'Flat' }).click();
  await expect(art(sift)).not.toHaveClass(/classic/);
}
/** Rubs the pointer over it. */
async function rub(sift: Sift) {
  const b = (await body(sift).boundingBox())!;
  for (const x of [20, 50, 20, 50, 20, 50]) await sift.page.mouse.move(b.x + x, b.y + 30, { steps: 3 });
}

test('another style is there only once you choose it, also after a restart, and goes again', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  await expect(art(sift)).toHaveClass(/classic/);
  await chooseNew(sift);
  await page.reload();
  await expect(art(sift)).not.toHaveClass(/classic/);
  await openPage(sift);
  await sift.brief.getByRole('button', { name: 'Classic' }).click();
  await expect(art(sift)).toHaveClass(/classic/);
});

test('the classic pet does not mind the pointer', async ({ sift }) => {
  await sift.open();
  await show(sift);
  await openPage(sift);
  await stay(sift);
  await rub(sift);
  await expect(pet(sift).locator('.pet')).toHaveAttribute('data-does', /sit|sleep/);
  await expect(pet(sift).locator('.pet')).not.toHaveAttribute('style', /look/);
});

test('stroked it is happy, and that is no question', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  await chooseNew(sift);
  await stay(sift);
  // On a slow machine the hand would rest between two moves, and that is no stroke.
  await page.clock.pauseAt(new Date('2026-01-07T10:00:00Z'));
  await rub(sift);
  await expect(pet(sift).locator('.pet')).toHaveAttribute('data-does', 'happy');
  await expect(says(sift)).toHaveText('Press me to hear what to do first.');
  await page.clock.runFor(3_000);
  // It may yawn first.
  await page.clock.resume();
  await expect(pet(sift).locator('.pet')).toHaveAttribute('data-does', /sit|sleep/);
});

test('its eyes follow the pointer, and stay still with less motion', async ({ sift, page }) => {
  await sift.open();
  await show(sift);
  await chooseNew(sift);
  const looks = () =>
    pet(sift)
      .locator('.pet')
      .evaluate((e) => Number((e as HTMLElement).style.getPropertyValue('--look-x')));
  await page.mouse.move(1500, 20);
  await expect.poll(looks).toBeGreaterThan(0.5);
  await page.mouse.move(0, 900);
  await expect.poll(looks).toBeLessThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.move(1500, 20);
  await expect.poll(looks).toBe(0);
});
