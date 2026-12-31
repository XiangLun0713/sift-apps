import type { PetNow } from '../src/api';
import { STARTERS } from '../src/pet/look';
import { expect, type Sift, test } from './sift';

const [KOPI, MOCHI, BOLT, BEBEK] = STARTERS;
const NOW: PetNow = {
  ...{ look: KOPI, others: [MOCHI, BOLT, BEBEK], design: 'classic' },
  ...{ stays: false, tells: [], by: 0, says: 0, text: '', opens: false },
  ...{ theme: 'dark', size: 13, everywhere: true, windows: true },
};
const all = (sift: Sift) => sift.page.locator('.pet');
const one = (sift: Sift, name: string) => all(sift).filter({ has: sift.page.getByRole('button', { name }) });
const more = (sift: Sift) => sift.brief.getByRole('region', { name: 'More pets' });
const names = (sift: Sift) => more(sift).locator('.along .petname').allTextContents();
const told = async (sift: Sift) => {
  const now = (await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined;
  return [now?.look, ...(now?.others ?? [])].map((look) => (look as { name: string } | undefined)?.name);
};
async function openDesk(sift: Sift, now: Partial<PetNow> = {}, dice?: number) {
  if (dice !== undefined)
    await sift.page.addInitScript((n) => {
      Math.random = () => n;
    }, dice);
  await sift.openPet((w) => {
    w.pet.now = { ...NOW, ...now };
    w.pet.pointer = [1400, 60];
  });
  await expect(all(sift)).toHaveCount(1 + (now.others ?? NOW.others!).length);
}
async function point(sift: Sift, x: number, y: number) {
  await sift.page.evaluate(
    (at) => {
      window.__fake.world.pet.pointer = at;
    },
    [x, y] as [number, number],
  );
  await sift.page.clock.runFor(100);
}
async function openPage(sift: Sift) {
  await sift.page.locator('#strip').getByRole('button', { name: 'Pet', exact: true }).click();
  await expect(more(sift)).toBeVisible();
}
async function bring(sift: Sift, name: string) {
  const another = more(sift).getByRole('button', { name: 'Bring another' });
  if ((await another.getAttribute('aria-expanded')) === 'false') await another.click();
  await more(sift)
    .getByRole('button', { name: `Bring ${name}` })
    .click();
}

test('you bring others, choose which is first and send them home, and Sift remembers it', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect.poll(() => told(sift)).toEqual(['Kopi']);
  await openPage(sift);
  for (const name of ['Mochi', 'Mochi', 'Bebek']) await bring(sift, name);
  await expect.poll(() => told(sift)).toEqual(['Kopi', 'Mochi', 'Mochi', 'Bebek']);

  await more(sift).getByRole('button', { name: 'Make Bebek the first' }).click();
  await expect.poll(() => told(sift)).toEqual(['Bebek', 'Mochi', 'Mochi', 'Kopi']);
  await more(sift).getByRole('button', { name: 'Send Mochi home' }).first().click();
  await expect(more(sift).getByRole('button', { name: 'Bring another' })).toBeFocused();
  await page.reload();
  await expect.poll(() => told(sift)).toEqual(['Bebek', 'Mochi', 'Kopi']);
  await openPage(sift);
  expect(await names(sift)).toEqual(['Mochi', 'Kopi']);
});

test('with the keyboard alone, the cursor never gets lost', async ({ sift }) => {
  await sift.open();
  await openPage(sift);
  await more(sift).getByRole('button', { name: 'Bring another' }).focus();
  await sift.press('Enter');
  await sift.tab();
  for (let n = 0; n < 6; n++) {
    await sift.press('Enter');
    await expect(more(sift).locator('.along li')).toHaveCount(n + 1);
    await expect(more(sift).getByRole('button', { name: 'Bring Kopi' })).toBeFocused();
  }
  const another = more(sift).getByRole('button', { name: 'Bring another' });
  await more(sift).getByRole('button', { name: 'Send Kopi home' }).last().focus();
  await sift.press('Enter');
  await expect(more(sift).locator('.along li')).toHaveCount(5);
  await expect(another).toBeFocused();
  await more(sift).getByRole('button', { name: 'Send all but Kopi home' }).focus();
  await sift.press('Enter');
  await expect(more(sift).locator('.along li')).toHaveCount(0);
  await expect(another).toBeFocused();
});

test('there is no most, and from the fifth on Sift says that they cost more', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await openPage(sift);
  for (let n = 0; n < 3; n++) await bring(sift, 'Bolt');
  await expect(more(sift).locator('.along li')).toHaveCount(3);
  await expect(more(sift)).not.toContainText('processor');
  const place = async () => (await more(sift).getByRole('button', { name: 'Bring Bolt' }).boundingBox())!.y;
  const before = await place();
  for (let n = 0; n < 9; n++) await bring(sift, 'Bolt');
  await expect(more(sift)).toContainText('13 pets go out together.');
  // What you press to bring the next one stays under your pointer.
  expect(await place()).toBe(before);
  await expect.poll(async () => (await told(sift)).length).toBe(13);
  await more(sift).getByRole('button', { name: 'Send all but Kopi home' }).click();
  await expect.poll(() => told(sift)).toEqual(['Kopi']);
  await expect(more(sift)).not.toContainText('processor');
});

test('each pet can have a style of its own, also one that comes with Sift, and they go out like that', async ({
  sift,
  page,
}) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await openPage(sift);
  await bring(sift, 'Mochi');
  await bring(sift, 'Bolt');
  await more(sift).getByLabel('Style of Mochi').selectOption('Clay');
  const mine = page.locator('.petmaker').getByRole('region', { name: 'Style' });
  await mine.getByRole('button', { name: 'Pixels' }).click();
  const styles = async () => {
    const now = (await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined;
    return now && [now.look, ...now.others!].map((look) => (look as { style?: string }).style ?? now.design);
  };
  await expect.poll(styles).toEqual(['pixels', 'clay', 'classic']);

  // The style for all is for the one that has none of its own.
  await sift.brief.locator('.styles').getByRole('button', { name: 'Ink' }).click();
  await expect.poll(styles).toEqual(['pixels', 'clay', 'ink']);
  await page.reload();
  await expect.poll(styles).toEqual(['pixels', 'clay', 'ink']);

  await openPage(sift);
  await mine.getByRole('button', { name: 'Same as the rest' }).click();
  await more(sift).getByLabel('Style of Mochi').selectOption('Same as the rest');
  await expect.poll(styles).toEqual(['ink', 'ink', 'ink']);
  await expect(mine.getByRole('button', { name: 'Same as the rest' })).toHaveCount(0);
});

test('a style for one of your own changes only that one', async ({ sift, page }) => {
  await sift.open();
  await openPage(sift);
  await page.getByRole('button', { name: 'Make a copy' }).click();
  await page.getByRole('button', { name: 'Make a copy' }).waitFor({ state: 'detached' });
  await sift.brief.getByRole('button', { name: 'New pet' }).click();
  await bring(sift, 'Kopi copy');
  await more(sift).getByLabel('Style of Kopi copy').selectOption('Clay');
  const kept = () =>
    page.evaluate(() =>
      (JSON.parse(localStorage.getItem('sift.pets.kept')!) as { own: { name: string; style?: string }[] }).own.map(
        (p) => `${p.name} ${p.style}`,
      ),
    );
  await expect.poll(kept).toEqual(['Kopi copy clay', 'New pet classic']);
});

test('one of yours that you remove does not come along any more, and comes again when you put it back', async ({
  sift,
  page,
}) => {
  await sift.open();
  await openPage(sift);
  await page.getByRole('button', { name: 'Make a copy' }).click();
  await bring(sift, 'Kopi copy');
  await bring(sift, 'Bolt');
  await page.getByRole('button', { name: 'Remove Kopi copy' }).click();
  await expect.poll(() => names(sift)).toEqual(['Bolt']);
  await page.getByRole('button', { name: 'Put Kopi copy back' }).click();
  await expect.poll(() => names(sift)).toEqual(['Bolt', 'Kopi copy']);
});

test('inside Sift there is one pet, the first', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await openPage(sift);
  await bring(sift, 'Bolt');
  await expect(all(sift)).toHaveCount(1);
  await expect(page.locator('.petw .petgrip')).toHaveText('Kopi');
});

test('on the desktop only the first speaks, over a pet beside it, and its words can be pressed', async ({ sift }) => {
  await openDesk(sift, {
    tells: [{ job: 'all', count: 2, sign: null }],
    says: 1,
    text: 'kim needs your review of web #11.',
    opens: true,
    stays: true,
  });
  await expect(all(sift).getByRole('status')).toHaveText(['kim needs your review of web #11.']);
  await expect(all(sift).locator('button > b')).toHaveText(['2']);
  await sift.page.clock.runFor(2_000);
  const words = (await sift.page.locator('.petbubble').boundingBox())!;
  const beside = (await one(sift, 'Say hello to Mochi').boundingBox())!;
  // They share the place, so this says something.
  expect(beside.x).toBeLessThan(words.x + words.width);
  await sift.page.getByRole('button', { name: 'Open it' }).click();
  expect(await sift.calls('ask_pet')).toEqual([{ ask: 'open', who: 0 }]);
});

test('another one that you press greets you and asks nothing', async ({ sift }) => {
  await openDesk(sift, { stays: true });
  await sift.page.clock.runFor(1_000);
  await sift.page.getByRole('button', { name: 'Say hello to Bolt' }).click();
  await expect(one(sift, 'Bolt')).toHaveAttribute('data-does', 'air');
  await expect
    .poll(async () => {
      await sift.page.clock.runFor(100);
      return one(sift, 'Bolt').getAttribute('data-does');
    })
    .toBe('wave');
  expect(await sift.calls('ask_pet')).toEqual([]);
});

test('each of them takes the mouse when you go to it, also straight from one to the next', async ({ sift }) => {
  await openDesk(sift, { stays: true });
  await sift.page.clock.runFor(500);
  const takes = async () => (await sift.calls('pet_takes')).map((c) => c.takes);
  const middles = await all(sift).evaluateAll((pets) =>
    pets.map((p) => {
      const b = p.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2] as const;
    }),
  );
  for (const [n, [x, y]] of middles.entries()) {
    await point(sift, x, y);
    await expect.poll(takes).toHaveLength(2 * n + 1);
    await expect(all(sift).nth(n)).toHaveAttribute('data-waits', 'true');
    await expect(sift.page.locator(".pet[data-waits='true']")).toHaveCount(1);
    await point(sift, x, y - 300);
    await expect.poll(takes).toHaveLength(2 * n + 2);
  }
  await point(sift, ...middles[0]!);
  await point(sift, ...middles[1]!);
  await expect(all(sift).nth(1)).toHaveAttribute('data-waits', 'true');
  await expect.poll(async () => (await takes()).at(-1)).toBe(true);
});

test('four ask no more about your windows and your pointer than one', async ({ sift, page }) => {
  await openDesk(sift, {}, 0.7);
  const asked = async () => {
    const before = await page.evaluate(() => window.__fake.calls.length);
    await page.clock.runFor(8_000);
    return (await page.evaluate(() => window.__fake.calls.map((c) => c.command))).slice(before);
  };
  await page.clock.runFor(2_000);
  const four = await asked();
  await page.evaluate((now) => window.__fake.fire('pet', now), { ...NOW, others: [] });
  await expect(all(sift)).toHaveCount(1);
  const alone = await asked();
  const count = (calls: string[], what: string) => calls.filter((c) => c === what).length;
  // One that sits looks once a second.
  expect(count(four, 'pet_ground')).toBeLessThanOrEqual(9);
  expect(count(four, 'pet_pointer')).toBeGreaterThan(0);
  expect(count(four, 'pet_pointer')).toBeLessThanOrEqual(count(alone, 'pet_pointer') + 1);
});

test('one walks at a time, and all get their turn', async ({ sift, page }) => {
  // With these dice each walks at every chance.
  await openDesk(sift, {}, 0.5);
  const walked = new Set<string>();
  for (let n = 0; n < 150; n++) {
    await page.clock.runFor(300);
    const ids = await all(sift).evaluateAll((pets) =>
      pets.flatMap((p) => ((p as HTMLElement).dataset.does === 'walk' ? [(p as HTMLElement).dataset.id!] : [])),
    );
    expect(ids.length).toBeLessThan(2);
    for (const id of ids) walked.add(id);
  }
  expect(walked.size).toBe(4);
});

test('with less motion four sit side by side', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDesk(sift);
  await page.clock.runFor(5_000);
  const lefts = await all(sift).evaluateAll((pets) => pets.map((p) => p.getBoundingClientRect().x));
  const sorted = lefts.toSorted((a, b) => a - b);
  for (let i = 1; i < 4; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(80);
});

test('nothing in the list of pets is cut off, at every text size and in the smallest window', async ({
  sift,
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  for (const size of [10, 18]) {
    await page.addInitScript((s) => {
      localStorage.setItem('sift.text', String(s));
      localStorage.setItem('sift.pets.along', '[2,3,4,2,3,4]');
    }, size);
    await sift.open();
    await openPage(sift);
    const wide = (e: Element) => e.scrollWidth - e.clientWidth;
    expect(await sift.brief.evaluate(wide)).toBe(0);
    for (const row of await more(sift).locator('.along li').all())
      expect(await row.evaluate(wide)).toBeLessThanOrEqual(0);
  }
});
