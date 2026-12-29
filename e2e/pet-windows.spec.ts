import type { PetGround, PetNow } from '../src/api';
import { STYLE_IDS } from '../src/pet/design';
import { expect, type Sift, test } from './sift';

const MADE_UP: PetNow = {
  look: {
    ...{ name: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf' },
    ...{ ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' },
  },
  ...{ stays: false, tells: [], by: 0, says: 0, text: '', opens: false },
  ...{ theme: 'dark', size: 13, everywhere: true, windows: true, design: 'classic' },
};
/** The screen is 1512 by 945. */
const FLOOR = 945;
const LOW = { id: 1, x: 300, y: 745, width: 400, height: 150 };
const HIGH = { id: 2, x: 600, y: 500, width: 500, height: 100 };
const pet = (sift: Sift) => sift.page.locator('.pet');
const looks = async (sift: Sift) => (await sift.calls('pet_ground')).length;
const feet = async (sift: Sift) => {
  const b = (await pet(sift).boundingBox())!;
  return { x: Math.round(b.x), y: Math.round(b.y + b.height) };
};
async function openDesk(sift: Sift, ground: Partial<PetGround>, now: Partial<PetNow> = {}, dice = 0.7, fails = '') {
  // The same dice each time: it sits when it could wander off, and sleeps when it has to stay.
  await sift.page.addInitScript((n) => {
    Math.random = () => n;
  }, dice);
  await sift.openPet((w) => {
    w.pet.now = { ...MADE_UP, ...now };
    if (fails) w.fails.pet_ground = fails;
    w.pet.pointer = [1400, 60];
    Object.assign(w.pet.ground, ground);
  });
  await expect(pet(sift)).toBeVisible();
}
/** Something changes on the desktop. `tells` is when macOS says so, as when another app comes to the front. */
async function change(sift: Sift, ground: Partial<PetGround>, tells = false) {
  await sift.page.evaluate(
    ([g, t]) => {
      Object.assign(window.__fake.world.pet.ground, g);
      if (t) window.__fake.fire('pet-ground');
    },
    [ground, tells] as const,
  );
}
/** Lets time go by until its feet are at this height and it stands. */
async function arrives(sift: Sift, y: number, seconds = 30) {
  for (let n = 0; n < seconds * 5; n++) {
    await sift.page.clock.runFor(200);
    if ((await feet(sift)).y === y && (await pet(sift).getAttribute('data-does')) !== 'air') return;
  }
  expect((await feet(sift)).y).toBe(y);
}
async function point(sift: Sift, x: number, y: number, pressed = false) {
  await sift.page.evaluate(
    (at) => {
      window.__fake.world.pet.pointer = at;
    },
    [x, y, pressed] as [number, number, boolean],
  );
  await sift.page.clock.runFor(100);
}

test('it goes to the window you stay in, over another one when that is too high', async ({ sift }) => {
  await openDesk(sift, { windows: [HIGH, LOW], front: 2 });
  await sift.page.clock.runFor(2_000);
  expect((await feet(sift)).y).toBe(FLOOR);
  await arrives(sift, LOW.y);
  await arrives(sift, HIGH.y);
  const { x } = await feet(sift);
  expect(x).toBeGreaterThanOrEqual(HIGH.x);
  expect(x).toBeLessThanOrEqual(HIGH.x + HIGH.width);
  await expect(pet(sift)).toHaveAttribute('data-over', '');
});

test('it rides along with a window that you drag, and falls when that closes', async ({ sift }) => {
  await openDesk(sift, { windows: [LOW], front: 1 });
  await arrives(sift, LOW.y);
  await point(sift, 500, 755, true);
  const from = await feet(sift);
  await change(sift, { windows: [{ ...LOW, x: 450, y: 600 }] });
  await point(sift, 650, 610, true);
  await sift.page.clock.runFor(60);
  await expect.poll(async () => (await feet(sift)).y).toBe(600);
  expect(Math.abs((await feet(sift)).x - from.x - 150)).toBeLessThan(25);
  await point(sift, 1400, 60);
  await change(sift, { windows: [], front: null }, true);
  await arrives(sift, FLOOR, 5);
});

test('inside a window it is half see-through and gets out of the way of the pointer', async ({ sift }) => {
  const tall = { id: 1, x: 200, y: 200, width: 900, height: 700 };
  await openDesk(sift, { windows: [tall], front: 1 });
  await arrives(sift, 900);
  await expect(pet(sift)).toHaveAttribute('data-over', 'work');
  await expect(pet(sift).getByRole('button')).toHaveCSS('opacity', '0.5');
  const before = await feet(sift);
  await point(sift, before.x - 20, 870);
  await sift.page.clock.runFor(1_000);
  // WebKit moves it by its own clock, which can be a little behind this one.
  await expect.poll(async () => (await feet(sift)).x).toBeGreaterThan(before.x + 60);
  expect(await sift.calls('pet_takes')).toEqual([]);
});

test('it can still be pressed there, and then it waits and shows fully', async ({ sift }) => {
  await openDesk(sift, { windows: [{ id: 1, x: 200, y: 200, width: 900, height: 700 }], front: 1 });
  await arrives(sift, 900);
  const { x, y } = await feet(sift);
  await point(sift, x + 40, y - 30);
  await expect.poll(async () => (await sift.calls('pet_takes')).at(-1)).toEqual({ takes: true });
  await sift.page.clock.runFor(1_000);
  await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep/);
  await expect(pet(sift).getByRole('button')).toHaveCSS('opacity', '1');
});

test('while you are on another screen it takes no step and stays where it is', async ({ sift }) => {
  await openDesk(sift, { windows: [LOW], front: 1 });
  await arrives(sift, LOW.y);
  await change(sift, { front: null, walks: false }, true);
  await sift.page.clock.runFor(100);
  const { x } = await feet(sift);
  for (let n = 0; n < 40; n++) {
    await sift.page.clock.runFor(500);
    await expect(pet(sift)).toHaveAttribute('data-does', /sit|sleep/);
  }
  expect(await feet(sift)).toEqual({ x, y: LOW.y });
});

test('until it knows which screen you use it takes no step, so two never walk at once', async ({ sift, page }) => {
  // A walk of some milliseconds can be too short to see, so each one is counted.
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...how) {
      if (this.matches('.pet')) document.body.dataset.walked = 'yes';
      return animate.apply(this, how);
    };
  });
  // With these dice it walks at the first chance.
  await openDesk(sift, {}, {}, 0.5, 'Not yet.');
  await page.clock.runFor(2_000);
  await expect(page.locator('body')).not.toHaveAttribute('data-walked');
  expect((await feet(sift)).x).toBe(20);
  await page.evaluate(() => {
    delete window.__fake.world.fails.pet_ground;
    window.__fake.fire('pet-ground');
  });
  await page.clock.runFor(12_000);
  await expect(page.locator('body')).toHaveAttribute('data-walked', 'yes');
  expect((await feet(sift)).x).toBeGreaterThan(20);
});

test('asleep it does not look at your windows, until you press something or go to another app', async ({ sift }) => {
  await openDesk(sift, { walks: false });
  const does = () => pet(sift).getAttribute('data-does');
  await expect
    .poll(async () => {
      await sift.page.clock.runFor(500);
      return does();
    })
    .toBe('sleep');
  await sift.page.clock.runFor(100);
  const before = await looks(sift);
  await sift.page.clock.runFor(3_000);
  expect(await does()).toBe('sleep');
  expect(await looks(sift)).toBe(before);
  await change(sift, {}, true);
  await expect.poll(() => looks(sift)).toBe(before + 1);
});

test('with less motion it appears in the window and does not jump', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDesk(sift, { windows: [HIGH], front: 2 });
  const seen = new Set<string>();
  for (let n = 0; n < 40; n++) {
    await page.clock.runFor(100);
    seen.add(`${(await feet(sift)).y} ${await pet(sift).getAttribute('data-does')}`);
  }
  expect([...seen]).toEqual([`${FLOOR} sit`, `${HIGH.y} sit`]);
});

test('near the top of the screen its words open downwards, so that none are cut off', async ({ sift, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const said = { text: 'kim needs your review of web #11. '.repeat(12), opens: true, size: 20 };
  await openDesk(sift, { windows: [{ ...HIGH, y: 70 }], front: 2 });
  await arrives(sift, 70);
  await page.evaluate((now) => window.__fake.fire('pet', now), { ...MADE_UP, ...said });
  const words = (await page.locator('.petbubble').boundingBox())!;
  expect(words.y).toBeGreaterThanOrEqual(0);
  expect(words.y + words.height).toBeLessThanOrEqual(FLOOR);
});

test('on the floor only, it never asks where your windows are', async ({ sift, page }) => {
  await openDesk(sift, { windows: [LOW], front: 1 }, { windows: false });
  await page.clock.runFor(8_000);
  expect((await feet(sift)).y).toBe(FLOOR);
  expect(await sift.calls('pet_ground')).toEqual([]);
});

test('you choose where it walks, and Sift remembers that', async ({ sift, page }) => {
  const told = async () => (await sift.calls('set_pet')).at(-1)?.pet as PetNow | undefined;
  await sift.open();
  await expect(sift.brief.locator('h1')).toBeVisible();
  await sift.press('p');
  await page.getByRole('button', { name: 'Let it out' }).click();
  await expect.poll(async () => (await told())?.windows).toBe(true);
  await page.locator('#strip').getByRole('button', { name: 'Pet' }).click();
  await sift.brief.getByRole('button', { name: 'Only on the floor' }).click();
  await expect.poll(async () => (await told())?.windows).toBe(false);
  await page.reload();
  await expect.poll(async () => (await told())?.windows).toBe(false);
});

/** With these dice it walks at every chance. */
const WALKS = 0.5;
test('while it walks, its place is written once and not for each step', async ({ sift, page }) => {
  await openDesk(sift, {}, {}, WALKS);
  await page.clock.runFor(1_000);
  await expect(pet(sift)).toHaveAttribute('data-does', 'walk');
  await pet(sift).evaluate((e) => {
    const seen = { n: 0 };
    Object.assign(window, { seen });
    new MutationObserver((all) => {
      seen.n += all.length;
    }).observe(e, { attributes: true, subtree: true });
  });
  const from = await feet(sift);
  await page.clock.runFor(3_000);
  await expect.poll(async () => (await feet(sift)).x - from.x).toBeGreaterThan(100);
  expect(await page.evaluate(() => (window as unknown as { seen: { n: number } }).seen.n)).toBe(0);
  // WebKit moves a box by itself. A picture, or a part of one, it works out again for each step.
  const moving = await pet(sift).evaluate((e) =>
    e.getAnimations({ subtree: true }).map((a) => {
      const { target } = a.effect as KeyframeEffect;
      return target instanceof HTMLElement ? 'a box' : 'a picture';
    }),
  );
  expect(moving.length).toBeGreaterThan(5);
  expect(new Set(moving)).toEqual(new Set(['a box']));
});

test('in every style each move is that of a box, whatever it does', async ({ sift, page }) => {
  for (const design of STYLE_IDS) {
    const now = { ...MADE_UP, design, stays: true };
    if (design === 'classic') await openDesk(sift, {}, now as PetNow);
    else await page.evaluate((then) => window.__fake.fire('pet', then), now);
    await expect(pet(sift).locator('.classic')).toHaveCount(design === 'classic' ? 1 : 0);
    const pictures = await pet(sift).evaluate((e) =>
      ['walk', 'sit', 'yawn', 'sleep', 'wake', 'wave', 'happy', 'air', 'land', 'dizzy', 'held'].filter((does) => {
        e.dataset.does = does;
        const all = e.getAnimations({ subtree: true }).map((a) => (a.effect as KeyframeEffect).target);
        return all.some((target) => !(target instanceof HTMLElement));
      }),
    );
    expect(pictures).toEqual([]);
  }
});

test('the eyes of one that walks past a still pointer stay on it, and macOS is not asked again', async ({
  sift,
  page,
}) => {
  await openDesk(sift, {}, { design: 'new' }, WALKS);
  await point(sift, 200, FLOOR - 200);
  await page.clock.runFor(1_000);
  const eyes = () => pet(sift).evaluate((e) => Number((e as HTMLElement).style.getPropertyValue('--look-x')));
  expect(await eyes()).toBeGreaterThan(0);
  const asked = (await sift.calls('pet_pointer')).length;
  for (let n = 0; n < 80 && (await feet(sift)).x < 220; n++) await page.clock.runFor(100);
  await page.clock.runFor(300);
  await expect.poll(eyes).toBeLessThan(0);
  expect((await sift.calls('pet_pointer')).length - asked).toBeLessThan(4);
});

test('words that come while it walks stop it where it is seen', async ({ sift, page }) => {
  await openDesk(sift, {}, {}, WALKS);
  await page.clock.runFor(3_000);
  await expect(pet(sift)).toHaveAttribute('data-does', 'walk');
  const { x } = await feet(sift);
  expect(x).toBeGreaterThan(60);
  await page.evaluate((now) => window.__fake.fire('pet', now), { ...MADE_UP, text: 'kim needs your review.' });
  await expect(pet(sift).getByRole('status')).toBeVisible();
  await page.clock.runFor(200);
  expect(Math.abs((await feet(sift)).x - x)).toBeLessThan(15);
});

test('one that walked under a still pointer leaves the next press to the app below', async ({ sift, page }) => {
  await openDesk(sift, {}, {}, WALKS);
  await point(sift, 200, FLOOR - 30);
  for (let n = 0; n < 60 && (await feet(sift)).x < 150; n++) await page.clock.runFor(100);
  await point(sift, 203, FLOOR - 30);
  await page.clock.runFor(200);
  expect(await sift.calls('pet_takes')).toEqual([]);
});

test('one that you drop on a pointer that waits for it can be picked up again at once', async ({ sift, page }) => {
  /** After its next look. */
  const takes = async () => {
    await page.clock.runFor(100);
    return (await sift.calls('pet_takes')).at(-1);
  };
  await openDesk(sift, {});
  await arrives(sift, FLOOR);
  const { x } = await feet(sift);
  await point(sift, x + 40, FLOOR - 200);
  await point(sift, x + 40, FLOOR - 30);
  // It gets no press before it has seen your pointer.
  await expect.poll(takes).toEqual({ takes: true });
  await page.mouse.move(x + 40, FLOOR - 30);
  await page.mouse.down();
  await page.mouse.move(x + 40, FLOOR - 500);
  await point(sift, x + 40, FLOOR - 500, true);
  await page.mouse.up();
  // Your pointer is at the floor before the pet.
  await point(sift, x + 40, FLOOR - 30);
  expect((await sift.calls('pet_takes')).at(-1)).toEqual({ takes: false });
  await arrives(sift, FLOOR);
  await expect.poll(takes).toEqual({ takes: true });
});
