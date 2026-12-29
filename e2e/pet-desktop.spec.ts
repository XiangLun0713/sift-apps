import type { PetNow } from '../src/api';
import { expect, type Sift, test } from './sift';

const MADE_UP: PetNow = {
  look: {
    ...{ name: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf' },
    ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' },
  },
  design: 'classic',
  stays: false,
  tells: [{ job: 'all', count: 0, sign: null }],
  by: 0,
  says: 1,
  text: 'kim needs your review of web #11.',
  opens: true,
  theme: 'dark',
  size: 13,
  everywhere: true,
  windows: true,
};
const pet = (sift: Sift) => sift.page.locator('.pet');
const body = (sift: Sift) => pet(sift).getByRole('button', { name: /^Ask Kopi what / });
const told = async (sift: Sift) => (await sift.calls('set_pet')).at(-1)?.pet as PetNow | null | undefined;
/** The see-through window by itself, as Rust opens it. */
async function openDesk(sift: Sift, now: PetNow = MADE_UP) {
  await sift.openPet((w) => {
    w.pet.now = now;
  });
  await expect(pet(sift)).toBeVisible();
}
/** Moves the pointer over the desktop, and lets the pet look where it is. */
async function point(sift: Sift, x: number, y: number) {
  await sift.page.evaluate(
    (at) => {
      window.__fake.world.pet.pointer = at;
    },
    [x, y] as [number, number],
  );
  await sift.page.clock.runFor(100);
}
const middle = async (sift: Sift) => {
  const b = (await pet(sift).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2] as const;
};

test('let out, it leaves its window and is told how it looks and what it says', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  expect(await sift.calls('set_pet')).toEqual([]);
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect(page.locator('.petw')).toHaveCount(0);
  await expect.poll(async () => (await told(sift))?.text).toBe('');
  await page.evaluate(() => window.__fake.fire('ask-pet', { ask: 'tell', who: 0 }));
  await expect.poll(async () => (await told(sift))?.text).toMatch(/^Start with web #\d+/);
  const said = (await told(sift))!;
  expect(said).toMatchObject({ opens: true, theme: 'dark', size: 13, look: { name: 'Kopi' } });
  const n = said.text.match(/#(\d+)/)![1]!;
  await page.evaluate(() => window.__fake.fire('ask-pet', { ask: 'open', who: 0 }));
  await expect(sift.brief.locator('.meta').first()).toContainText(`#${n}`);
  await expect.poll(async () => (await told(sift))?.text).toBe('');
});

test('it goes home from the desktop, and P takes it off', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect(page.locator('.petw')).toHaveCount(0);
  await page.reload();
  await expect.poll(async () => (await told(sift))?.look).toBeTruthy();
  await page.evaluate(() => window.__fake.fire('ask-pet', { ask: 'home', who: 0 }));
  await expect(page.locator('.petw')).toBeVisible();
  await expect.poll(() => told(sift)).toBeNull();
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect.poll(async () => (await told(sift))?.look).toBeTruthy();
  await sift.press('p');
  await expect.poll(() => told(sift)).toBeNull();
  await expect(page.locator('.petw')).toHaveCount(0);
});

test('when the desktop does not work, it stays in Sift and says why', async ({ sift, page }) => {
  await sift.open((w) => {
    w.fails.set_pet = 'There is no screen.';
  });
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect(page.locator('.pettalk')).toContainText('I could not go out. There is no screen.');
});

test('nothing asked on the desktop can approve, post or merge', async ({ sift, page }) => {
  await sift.open();
  await sift.pick('Tidy the docs');
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect(page.locator('.petw')).toHaveCount(0);
  for (const what of ['approve', 'merge', 'toString', 'tell', 'open', 'hush', 'home'])
    await page.evaluate((ask) => window.__fake.fire('ask-pet', { ask, who: 0 }), what);
  await sift.wait();
  for (const command of ['review', 'reply', 'say', 'merge', 'react', 'set_draft', 'set_open', 'save_draft'])
    expect(await sift.calls(command), command).toEqual([]);
});

test('its window shows the pet and its words, and nothing with a colour behind them', async ({ sift, page }) => {
  await openDesk(sift);
  await expect(pet(sift).getByRole('status')).toHaveText('kim needs your review of web #11.');
  for (const what of ['html', 'body', '#root', '.desk'])
    expect(await page.locator(what).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  for (const [button, ask] of [
    ['Open it', 'open'],
    ['Close', 'hush'],
    ['Go home', 'home'],
  ] as const) {
    await pet(sift).getByRole('button', { name: button }).click();
    await expect.poll(async () => (await sift.calls('ask_pet')).at(-1)).toEqual({ ask, who: 0 });
  }
  await body(sift).click();
  await expect.poll(async () => (await sift.calls('ask_pet')).at(-1)).toEqual({ ask: 'tell', who: 0 });
  // It hears what is new.
  await page.evaluate((now) => window.__fake.fire('pet', now), {
    ...MADE_UP,
    text: '',
    tells: [{ job: 'all', count: 2, sign: null }],
  });
  await expect(pet(sift).getByRole('status')).toHaveCount(0);
  await expect(body(sift)).toContainText('2');
  const asked = new Set(await page.evaluate(() => window.__fake.calls.map((c) => c.command)));
  expect([...asked].sort()).toEqual(['ask_pet', 'pet_ground', 'pet_now', 'pet_pointer']);
});

test('it takes the mouse only while you are at it', async ({ sift }) => {
  await openDesk(sift, { ...MADE_UP, text: '', stays: true });
  await point(sift, 700, 100);
  await sift.page.clock.runFor(2_000);
  expect(await sift.calls('pet_takes')).toEqual([]);
  await point(sift, ...(await middle(sift)));
  await expect.poll(() => sift.calls('pet_takes')).toEqual([{ takes: true }]);
  await point(sift, 700, 100);
  await expect.poll(() => sift.calls('pet_takes')).toEqual([{ takes: true }, { takes: false }]);
});

test('its eyes follow the pointer over other apps', async ({ sift }) => {
  await openDesk(sift, { ...MADE_UP, design: 'new', text: '', stays: true });
  const looks = () => pet(sift).evaluate((e) => Number((e as HTMLElement).style.getPropertyValue('--look-x')));
  await point(sift, 1400, 100);
  await expect.poll(looks).toBeGreaterThan(0.5);
  expect(await sift.calls('pet_takes')).toEqual([]);
});

test('it is stroked on the desktop, where its window hears no mouse', async ({ sift }) => {
  await openDesk(sift, { ...MADE_UP, design: 'new', says: 0, text: '', stays: true });
  const [x, y] = await middle(sift);
  await point(sift, x + 200, y);
  for (const by of [-20, 20, -20, 20, -20, 20]) await point(sift, x + by, y);
  await expect(pet(sift)).toHaveAttribute('data-does', 'happy');
});

test('its words stay on the screen on both sides', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, stays: true });
  const bubble = page.locator('.petbubble');
  const fits = async () => {
    const b = (await bubble.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(1512);
  };
  await fits();
  const [x, y] = await middle(sift);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(1490, 700, { steps: 4 });
  await page.mouse.up();
  await page.clock.runFor(2_000);
  await fits();
  const b = (await pet(sift).boundingBox())!;
  expect(b.x).toBeGreaterThan(1300);
  expect(Math.round(b.y + b.height)).toBe(945);
});

/** The pointer goes to another screen: Rust says nothing about where, and tells only the window over there. */
async function away(sift: Sift) {
  await sift.page.evaluate(() => {
    window.__fake.world.pet.pointer = null;
  });
  await sift.page.clock.runFor(100);
}
const looks = async (sift: Sift) => (await sift.calls('pet_pointer')).length;

test('it speaks only on the screen with the pointer, and asks for the pointer only there', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, stays: true });
  const words = pet(sift).getByRole('status');
  await expect(words).toHaveText('kim needs your review of web #11.');
  await away(sift);
  await expect(words).toHaveCount(0);
  await expect(body(sift)).toBeVisible();
  const asked = await looks(sift);
  await page.clock.runFor(2_000);
  expect(await looks(sift)).toBe(asked);
  // Rust tells it that the pointer came back.
  await page.evaluate(() => {
    window.__fake.world.pet.pointer = [700, 100];
    window.__fake.fire('pet-look');
  });
  await expect(words).toHaveText('kim needs your review of web #11.');
  await page.clock.runFor(1_000);
  await point(sift, ...(await middle(sift)));
  await expect.poll(() => lastTakes(sift)).toBe(true);
});

test('while the mouse lies still it asks for nothing, and a move is noticed at once', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, text: '', stays: true });
  await point(sift, 700, 100);
  await page.clock.runFor(1_000);
  const asked = await looks(sift);
  await page.clock.runFor(4_000);
  expect((await looks(sift)) - asked).toBeLessThanOrEqual(2);
  await point(sift, ...(await middle(sift)));
  await expect.poll(() => lastTakes(sift)).toBe(true);
});

test('it hops once for what it says, and not again when the pointer comes back', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, stays: true });
  await expect(pet(sift)).toHaveAttribute('data-does', 'air');
  await page.clock.runFor(5_000);
  await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep/);
  await away(sift);
  await expect(pet(sift).getByRole('status')).toHaveCount(0);
  await page.evaluate(() => {
    window.__fake.world.pet.pointer = [700, 100];
    window.__fake.fire('pet-look');
  });
  await expect(pet(sift).getByRole('status')).toBeVisible();
  await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep/);
});

test('a window that loses the pointer lets the mouse through again', async ({ sift }) => {
  await openDesk(sift, { ...MADE_UP, text: '', stays: true });
  await point(sift, 700, 100);
  await point(sift, ...(await middle(sift)));
  await expect.poll(() => sift.calls('pet_takes')).toEqual([{ takes: true }]);
  await away(sift);
  await expect.poll(() => sift.calls('pet_takes')).toEqual([{ takes: true }, { takes: false }]);
});

test('it shows on every screen until you choose the main one, and remembers that', async ({ sift, page }) => {
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect.poll(async () => (await told(sift))?.everywhere).toBe(true);
  await page.locator('#strip').getByRole('button', { name: 'Pet' }).click();
  await sift.brief.getByRole('button', { name: 'Main screen only' }).click();
  await expect.poll(async () => (await told(sift))?.everywhere).toBe(false);
  await page.reload();
  await expect.poll(async () => (await told(sift))?.everywhere).toBe(false);
});

const lastTakes = async (sift: Sift) => (await sift.calls('pet_takes')).at(-1)?.takes ?? false;
/** Says something, as it does when you press the pet. It hops, and its words open beside it. */
async function speak(sift: Sift) {
  await sift.page.evaluate((now) => window.__fake.fire('pet', now), { ...MADE_UP, stays: true, says: 2 });
  await expect(pet(sift).getByRole('status')).toBeVisible();
}

test('after a press near its feet, a quick move to its words gets the next press', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, text: '', says: 0, stays: true });
  await point(sift, 700, 100);
  const box = (await pet(sift).boundingBox())!;
  const feet = [box.x + box.width / 2, box.y + box.height - 4] as const;
  await point(sift, ...feet);
  await expect.poll(() => lastTakes(sift)).toBe(true);
  await speak(sift);
  // It hops off the pointer and lands under it again.
  for (let n = 0; n < 20; n++) await page.clock.runFor(80);
  await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep|wave/);
  await expect.poll(() => lastTakes(sift)).toBe(true);
  // A second press on the pet reaches it too, and then the pointer goes over the gap between two looks.
  const close = (await pet(sift).getByRole('button', { name: 'Close' }).boundingBox())!;
  await point(sift, close.x + close.width / 2, close.y + close.height / 2);
  await expect.poll(() => lastTakes(sift)).toBe(true);
});

test('a press right beside the pet or its words goes to the app below', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, text: '', says: 0, stays: true });
  const beside = async (what: string) => {
    const b = (await page.locator(what).boundingBox())!;
    for (const [x, y] of [
      [b.x - 3, b.y + b.height / 2],
      [b.x + b.width + 3, b.y + b.height / 2],
      [b.x + b.width / 2, b.y - 3],
    ] as const) {
      await point(sift, x, y);
      await page.clock.runFor(300);
      expect(await lastTakes(sift), `${what} at ${x}, ${y}`).toBe(false);
    }
  };
  await beside('.pet button');
  await speak(sift);
  await page.clock.runFor(3_000);
  await beside('.pet > button');
  await beside('.petbubble');
});

test('near the pet it looks more often, but only while the pointer moves', async ({ sift, page }) => {
  await openDesk(sift, { ...MADE_UP, stays: true });
  await point(sift, 700, 100);
  const looksIn = async (ms: number) => {
    const before = await looks(sift);
    await page.clock.runFor(ms);
    return (await looks(sift)) - before;
  };
  await page.clock.runFor(400);
  const b = (await page.locator('.petbubble').boundingBox())!;
  await point(sift, b.x + 10, b.y - 60);
  await page.clock.runFor(400);
  expect(await looksIn(800)).toBeLessThanOrEqual(11);
  expect(await lastTakes(sift)).toBe(false);
  // It comes closer, and is on the words well before the next regular look.
  await page.evaluate(
    ([x, y]) => {
      window.__fake.world.pet.pointer = [x!, y!];
    },
    [b.x + 12, b.y - 40],
  );
  await page.clock.runFor(80);
  await page.evaluate(
    ([x, y]) => {
      window.__fake.world.pet.pointer = [x!, y!];
    },
    [b.x + 20, b.y + 20],
  );
  await page.clock.runFor(25);
  await expect.poll(() => lastTakes(sift)).toBe(true);
});
