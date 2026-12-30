import type { ChangedFile } from '../src/model';
import { expect, type Sift, test } from './sift';
import { file, many, type World } from './world';

const ask = (line: number, question: string) => ({
  ...{ path: 'src/auth/token.ts', line, lines: 1, question },
  ...{ why: 'The check on the date is gone.', comment: question },
});
/** Two questions on one PR, so there is one after the first. */
const two = (w: World) => {
  w.questions.all = [ask(2, 'What happens when tokens never expire?'), ask(4, 'Is three enough?')];
};
const now = (sift: Sift) => sift.diff.getByRole('region', { name: 'Now' });
const title = (sift: Sift) => now(sift).locator('h2');
const place = (sift: Sift) => now(sift).locator('.whereat');
const facts = (sift: Sift) => sift.brief.locator('.factline');
const approve = (sift: Sift) => sift.actions.getByRole('button', { name: /^Approve/ });
const more = (sift: Sift, name: string) => sift.page.getByRole('button', { name, exact: true });
const files = (sift: Sift) => sift.brief.locator('[data-part=files]');
const withFiles = (w: World, files: ChangedFile[]) => {
  const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
  w.files[`acme/web#13@${pr.headRefOid}`] = files;
  (w.queue.briefs as Record<string, unknown>)['acme/web#13'] = undefined;
};

test('the new page is a beta that is off until you turn it on, and off again all is as it was', async ({
  sift,
  page,
}) => {
  await sift.start(two);
  await sift.pick('Change sign-in');
  const before = async () => {
    await expect(sift.panel('list')).toBeVisible();
    await expect(sift.panel('brief').getByRole('region', { name: 'Now' })).toBeVisible();
    await expect(page.locator('.onepage')).toHaveCount(0);
    await sift.press('f');
    await expect(sift.dialog('Focus mode')).toContainText('How long do you have?');
    await sift.press('Escape');
  };
  await before();
  const flip = async () => {
    await sift.settings('Beta features');
    await page.getByLabel('Try the new page').click();
    await sift.press('Escape');
    await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  };
  await flip();
  await expect(page.locator('.onepage')).toBeVisible();
  await sift.press('f');
  await expect(page.locator('.room')).toBeVisible();
  await sift.press('Escape');
  await flip();
  await before();
});

test.describe('with the new page on', () => {
  test.beforeEach(({ sift }) => sift.newPage());

  test('a PR opens with one question, one line of facts and its code', async ({ sift }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    await expect(place(sift)).toHaveText('1 of 2 places');
    await expect(title(sift)).toHaveText('What happens when tokens never expire?');
    await expect(sift.brief).not.toContainText('Is three enough?');
    await expect(facts(sift)).toHaveText(/^High risk: sign-in and permissions.*Checks pass, no conflicts$/);
    await expect(sift.diff).toContainText('const t0');
    await expect(files(sift)).toHaveCount(0);
    await expect(sift.page.locator('#strip')).toHaveCount(0);
    // One page: what it is about, its code, and no column beside them.
    await expect(sift.diff.locator('#brief h1')).toHaveText('Change sign-in');
    await expect(sift.panel('list')).toBeHidden();
  });

  test('the question stands beside its line, also in a long file', async ({ sift, page }) => {
    await sift.start((w) => {
      withFiles(w, [file('src/auth/token.ts', many(200, 'row'))]);
      w.questions.all = [ask(60, 'Is row sixty needed?'), ask(150, 'And this one?')];
    });
    await sift.pick('Change sign-in');
    for (const [line, words] of [
      [60, 'Is row sixty needed?'],
      [150, 'And this one?'],
    ] as const) {
      await sift.press('ArrowRight');
      await expect(title(sift)).toHaveText(words);
      await page.clock.runFor(1000);
      const far = async () => {
        const row = await sift.diff.locator(`.l2[data-now="${line}"]`).boundingBox();
        const note = await now(sift).boundingBox();
        return Math.abs((row?.y ?? 9999) - (note?.y ?? 0));
      };
      await expect.poll(far).toBeLessThan(40);
    }
  });

  test('the line you are at stays when the text above the code gets longer', async ({ sift, page }) => {
    await sift.start((w) => {
      withFiles(w, [file('src/auth/token.ts', many(200, 'row'))]);
      w.questions.all = [ask(150, 'And this one?')];
    });
    await sift.pick('Change sign-in');
    await sift.press('ArrowRight');
    await page.clock.runFor(1000);
    const row = sift.diff.locator('.l2[data-now="150"]');
    const before = (await row.boundingBox())!.y;
    await sift.diff.locator('#brief').evaluate((e) => {
      e.style.paddingTop = '300px';
    });
    // The line is put back before the browser paints, which the fake clock knows nothing of.
    await expect.poll(async () => Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(3);
  });

  test('the queue is a row of shapes, which open a PR, and the list comes over the page', async ({ sift, page }) => {
    await sift.start(two);
    const shelf = page.getByRole('navigation', { name: 'Your list' });
    await shelf.getByRole('button', { name: 'Change sign-in, high risk' }).click();
    await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
    await shelf.getByRole('button', { name: 'List' }).click();
    await expect(sift.panel('list')).toBeVisible();
    await sift.press('Escape');
    await expect(sift.panel('list')).toBeHidden();
    await expect(sift.brief.locator('h1')).toHaveText('Change sign-in');
  });

  test('X goes from question to question, and only at the end Approve stands out', async ({ sift }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    // The first press only shows what it is about.
    await sift.press('x');
    await expect(now(sift).getByRole('button', { name: /^Let it go/ })).toBeVisible();
    await expect(title(sift)).toHaveText('What happens when tokens never expire?');
    await sift.press('x');
    await expect(title(sift)).toHaveText('Is three enough?');
    await expect(approve(sift)).not.toHaveClass(/main/);
    await sift.press('x');
    await expect(place(sift)).toHaveText('Decide');
    await expect(title(sift)).toHaveText('Every changed line has been on your screen');
    await expect(approve(sift)).toHaveClass(/main/);
    expect(await sift.calls('post_review')).toEqual([]);
  });

  test('a second Enter answers nothing and approves nothing', async ({ sift, page }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    await sift.press('ArrowRight');
    await now(sift)
      .getByRole('button', { name: /^Let it go/ })
      .focus();
    await sift.press('Enter');
    await expect(title(sift)).toHaveText('Is three enough?');
    await expect(title(sift)).toBeFocused();
    await sift.press('Enter');
    await expect(title(sift)).toHaveText('Is three enough?');
    await now(sift)
      .getByRole('button', { name: /^Let it go/ })
      .focus();
    await sift.press('Enter');
    await expect(place(sift)).toHaveText('Decide');
    await sift.press('Enter');
    await page.clock.runFor(2000);
    await expect(sift.toast).not.toContainText(/approv(ed|ing) web/i);
    await sift.wait();
    expect(await sift.calls('post_review')).toEqual([]);
  });

  test('A on an open question goes there first, and approves only at the end', async ({ sift }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    await sift.press('ArrowRight');
    await sift.press('ArrowRight');
    await expect(title(sift)).toHaveText('Is three enough?');
    await sift.press('a');
    await expect(title(sift)).toHaveText('What happens when tokens never expire?');
    await sift.wait();
    expect(await sift.calls('post_review')).toEqual([]);
  });

  test('a push at the end brings you back, because the code is not what you saw', async ({ sift }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    for (let i = 0; i < 3; i++) await sift.press('x');
    await expect(place(sift)).toHaveText('Decide');
    await sift.news((w) => {
      const pr = w.queue.queue.asked.find((p) => p.title === 'Change sign-in')!;
      pr.headRefOid = 'f'.repeat(40);
    });
    await expect(place(sift)).toHaveText('1 of 2 places');
    await expect(approve(sift)).not.toHaveClass(/main/);
  });

  test('the list that comes over the page leaves the cursor where you just put it', async ({ sift, page }) => {
    await sift.start(two);
    await sift.pick('Change sign-in');
    await expect(sift.panel('list')).toBeHidden();
    await page.evaluate(async () => {
      const drawn = () => new Promise(requestAnimationFrame);
      dispatchEvent(new KeyboardEvent('keydown', { key: '\\', bubbles: true }));
      await drawn();
      document.querySelector<HTMLElement>('[aria-label="More for the list"]')!.focus();
      for (let i = 0; i < 6; i++) await drawn();
    });
    await expect(more(sift, 'More for the list')).toBeFocused();
  });
});
