import { expect, type Sift, test } from './sift';

// What you look at and press stays where it was while you go from one thing to the next.

const left = (sift: Sift, at: string) =>
  sift.page
    .locator(at)
    .first()
    .evaluate((e) => Math.round(e.getBoundingClientRect().left));
const ground = (sift: Sift, at: string) =>
  sift.page.locator(at).evaluate((e) => {
    // The ground of a panel is on it or on what fills it.
    for (let o: Element | null = e; o; o = o.parentElement) {
      const { backgroundColor } = getComputedStyle(o);
      if (backgroundColor !== 'rgba(0, 0, 0, 0)') return backgroundColor;
    }
    return '';
  });

for (const width of [1100, 1512, 2200])
  test(`every settings page begins at the same place and has the same ground, ${width} wide`, async ({
    sift,
    page,
  }) => {
    await page.setViewportSize({ width, height: 945 });
    await sift.open();
    await sift.press('Meta+,');
    const names = await page.locator('#rows .setroom').allTextContents();
    expect(names.length).toBeGreaterThan(15);
    const begins: Record<string, number> = {};
    let columns = 0;
    for (const name of names) {
      await sift.room(name).click();
      const tabs = sift.brief.getByRole('navigation', { name: 'Pages here' }).getByRole('button');
      const count = Math.max(1, await tabs.count());
      for (let i = 0; i < count; i++) {
        if (i) await tabs.nth(i).click();
        const title = (await sift.brief.locator('h1').first().textContent())!;
        begins[title] = await left(sift, '#brief h1');
        if (count > 1) begins[`the tabs of ${title}`] = await left(sift, '.roomtabs button');
        if (!(await page.locator('#diff').isVisible())) continue;
        columns++;
        expect(await ground(sift, '#diff'), title).toBe(await ground(sift, '#brief'));
      }
    }
    expect(columns).toBeGreaterThan(1);
    expect(new Set(Object.values(begins)).size, JSON.stringify(begins)).toBe(1);
  });

test('the foot of the list is about your PRs, so the settings have none', async ({ sift, page }) => {
  await sift.open();
  await expect(page.locator('#strip')).toBeVisible();
  await sift.press('Meta+,');
  await expect(sift.brief.locator('h1')).toHaveText('Repositories');
  await expect(page.locator('#strip')).toHaveCount(0);
  await sift.press('Escape');
  await expect(page.locator('#strip')).toBeVisible();
});

test('the button beside Approve stays in its place from one PR to the next', async ({ sift, page }) => {
  await sift.start();
  const at = async (title: string) => {
    await sift.pick(title);
    const comment = page.locator('#act').getByRole('button', { name: /^Comment/ });
    await expect(comment).toBeVisible();
    return Math.round((await comment.boundingBox())!.x);
  };
  const first = await at('Tidy the docs');
  expect(await at('Change sign-in')).toBe(first);
  expect(await at('Same number elsewhere')).toBe(first);
});

test('the sign of the risk stands in the middle of the line it belongs to', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Change sign-in');
  const off = await page.evaluate(() => {
    const middle = (e: Element) => {
      const { top, height } = e.getBoundingClientRect();
      return top + height / 2;
    };
    const rows = [...document.querySelectorAll('#rows .row')].flatMap((row) => {
      const sign = row.querySelector('.g .grain');
      const title = row.querySelector('.t');
      if (!sign || !title) return [];
      const line = title.getBoundingClientRect().top + parseFloat(getComputedStyle(title).lineHeight) / 2;
      return [middle(sign) - line];
    });
    const fact = document.querySelector('#brief .facts dd .grain')!;
    return { rows, fact: middle(fact) - middle(fact.closest('dd')!) };
  });
  expect(off.rows.length).toBeGreaterThan(2);
  for (const by of [...off.rows, off.fact]) expect(Math.abs(by)).toBeLessThanOrEqual(1);
});

test('the pet you change in the settings is as large as in Sift', async ({ sift, page }) => {
  await sift.open();
  await sift.settings('Pet');
  const pet = page.locator('.petshow > div').first();
  await expect(pet).toBeVisible();
  expect((await pet.boundingBox())!.width).toBe(80);
});
