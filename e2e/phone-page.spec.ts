import { expect, type Page, test } from '@playwright/test';
import type { PhoneAnswer } from '../src/api';
import type { Bag } from '../src/phone/bag';

const bag = (names: string[], comment = 'Should this have an end date?'): Bag => ({
  at: 1_767_776_400,
  more: 1,
  read: [],
  prs: [
    {
      pr: { owner: 'acme', repo: 'web', number: 13 },
      key: 'acme/web#13',
      commit: 'a'.repeat(40),
      title: 'Change sign-in',
      author: 'lee',
      risk: 'high',
      minutes: 7,
      summary: 'Sessions move to a new store.',
      questions: names.map((name) => ({
        name,
        path: 'src/auth/token.ts',
        line: 2,
        question: `Is ${name} right?`,
        why: 'Tokens never expire.',
        comment,
        code: [{ type: '+', n: 2, text: '<b>const t = 1;</b>' }],
      })),
    },
  ],
});

/** The Mac, as the phone sees it. While it is out of reach every request fails. */
class Mac {
  reach = true;
  paired = true;
  got: PhoneAnswer[] = [];
  bag = bag(['one', 'two', 'three', 'four', 'five']);
  async start(page: Page, key = 'secret') {
    await page.clock.install({ time: new Date('2026-01-07T09:00:00Z') });
    await page.route(/\/phone\/(bag|pair|answers)$/, async (route) => {
      if (!this.reach) return route.abort();
      const asked = route.request();
      const what = asked.url().split('/').pop();
      if (what === 'pair') {
        const { code } = asked.postDataJSON();
        return code === '12345678'
          ? route.fulfill({ json: { key: 'secret' } })
          : route.fulfill({ status: 403, json: { left: 4 } });
      }
      if (!this.paired || asked.headers().authorization !== 'Bearer secret')
        return route.fulfill({ status: 401, json: {} });
      if (what === 'bag') return route.fulfill({ json: this.bag });
      this.got.push(...asked.postDataJSON().answers);
      return route.fulfill({ json: {} });
    });
    if (key)
      await page.addInitScript((k) => {
        localStorage.getItem('sift.phone') ?? localStorage.setItem('sift.phone', JSON.stringify({ key: k }));
      }, key);
  }
}
const fine = (page: Page) => page.getByRole('button', { name: "It's fine" });

// The page itself is asked for in the tests below, not its copy on the phone.
test.describe('with the Mac', () => {
  test.use({ serviceWorkers: 'block' });

  test('five questions answered without a signal reach the Mac later, after a restart too', async ({ page }) => {
    const mac = new Mac();
    await mac.start(page);
    await page.goto('/phone/');
    await expect(page.locator('h1')).toHaveText('Is one right?');
    await expect(page.locator('pre')).toHaveText('+<b>const t = 1;</b>');
    mac.reach = false;
    for (const name of ['one', 'two', 'three', 'four']) {
      await expect(page.locator('h1')).toHaveText(`Is ${name} right?`);
      await fine(page).click();
    }
    await page.getByRole('button', { name: 'Ask lee' }).click();
    await page.clock.runFor(6000);
    await expect(page.locator('h1')).toHaveText('Every question is answered');
    await expect(page.locator('#status')).toContainText('Your Mac is out of reach. 5 answers waiting for it.');
    await page.reload();
    await expect(page.locator('#status')).toContainText('5 answers waiting');
    expect(mac.got).toEqual([]);

    mac.reach = true;
    await page.clock.runFor(21_000);
    await expect(page.locator('#status')).toHaveText('Your Mac is in reach.');
    expect(mac.got.map((a) => [a.question, a.say])).toEqual([
      ['one', 'fine'],
      ['two', 'fine'],
      ['three', 'fine'],
      ['four', 'fine'],
      ['five', 'ask'],
    ]);
    // The Mac has not packed again, and still nothing is asked or sent twice.
    await page.clock.runFor(21_000);
    await expect(page.locator('h1')).toHaveText('Every question is answered');
    expect(mac.got).toHaveLength(5);
  });

  test('an answer can be taken back for five seconds and never reaches the Mac', async ({ page }) => {
    const mac = new Mac();
    await mac.start(page);
    await page.goto('/phone/');
    await fine(page).click();
    await expect(page.locator('h1')).toHaveText('Is two right?');
    await page.clock.runFor(3000);
    expect(mac.got).toEqual([]);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('h1')).toHaveText('Is one right?');
    await page.clock.runFor(21_000);
    expect(mac.got).toEqual([]);
    await fine(page).click();
    await page.clock.runFor(6000);
    await expect.poll(() => mac.got.length).toBe(1);
    await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();
  });

  test('a question without a comment needs your own words, and news leaves them alone', async ({ page }) => {
    const mac = new Mac();
    mac.bag = bag(['one', 'two'], '');
    await mac.start(page);
    await page.goto('/phone/');
    const ask = page.getByRole('button', { name: 'Ask lee' });
    await expect(ask).toBeDisabled();
    await page.getByLabel('What to ask lee').fill('Why 1?');
    mac.bag = { ...mac.bag, at: mac.bag.at + 60 };
    await page.clock.runFor(21_000);
    await expect(page.getByLabel('What to ask lee')).toHaveValue('Why 1?');
    await expect(page.getByLabel('What to ask lee')).toBeFocused();
    await ask.click();
    await page.clock.runFor(6000);
    await expect.poll(() => mac.got.map((a) => a.text)).toEqual(['Why 1?']);
  });

  test('the code from the camera pairs, and a wrong one says how many tries are left', async ({ page }) => {
    const mac = new Mac();
    await mac.start(page, '');
    await page.goto('/phone/#12345678');
    const box = page.getByLabel('The code on your Mac');
    await expect(box).toHaveValue('12345678');
    await box.fill('1111 1111');
    await page.getByRole('button', { name: 'Pair' }).click();
    await expect(page.getByRole('alert')).toHaveText('That is not the code. 4 tries left.');
    await box.fill('1234 5678');
    await page.getByRole('button', { name: 'Pair' }).click();
    await expect(page.locator('h1')).toHaveText('Is one right?');
    expect(page.url()).not.toContain('#');
  });

  test('Safari on a Mac asks for the code, and only an iPhone is sent to its Home Screen', async ({ page }) => {
    // Both know `standalone`, which the WebKit of these tests has on a Mac only.
    const be = (touches: number) =>
      page.addInitScript((touches) => {
        Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
        Object.defineProperty(navigator, 'maxTouchPoints', { value: touches, configurable: true });
      }, touches);
    await new Mac().start(page, '');
    await be(0);
    await page.goto('/phone/');
    await expect(page.locator('h1')).toHaveText('Pair with your Mac');
    await be(5);
    await page.reload();
    await expect(page.locator('h1')).toHaveText('Put Sift on your Home Screen');
  });

  test('an unpaired phone deletes its copy of the queue', async ({ page }) => {
    const mac = new Mac();
    await mac.start(page);
    await page.goto('/phone/');
    await expect(page.locator('h1')).toHaveText('Is one right?');
    mac.paired = false;
    await page.clock.runFor(21_000);
    await expect(page.getByRole('alert')).toContainText('its copy of the queue is deleted');
    expect(await page.evaluate(() => localStorage.getItem('sift.phone'))).not.toContain('acme');
  });
});
