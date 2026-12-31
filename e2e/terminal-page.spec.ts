import type { Page } from '@playwright/test';
import { expect, type Sift, test } from './sift';

const text = (page: Page) => page.locator('.screen:not([hidden]) .xterm-rows');
const typed = async (sift: Sift) => (await sift.calls('terminal_write')).map((c) => c.text).join('');
/** Tells the page something new, as Rust does when you go to another PR. */
const change = (page: Page, to: Partial<(typeof window)['__fake']['world']['terminal']>) =>
  page.evaluate((t) => {
    Object.assign(window.__fake.world.terminal, t);
    dispatchEvent(new Event('made-up terminal'));
  }, to);
const paste = (page: Page, what: string) =>
  page.evaluate((t) => {
    const e = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: { getData: () => t } });
    (document.activeElement ?? document.body).dispatchEvent(e);
  }, what);

const API = {
  n: 2,
  repo: 'globex/api',
  number: 9,
  author: null,
  known: true,
  yours: { folder: '~/code/api', branch: 'trunk' },
  own: null,
  problem: null,
};
/** The keyboard goes back to Sift, as when you click on another PR. */
const leave = (page: Page) =>
  page.evaluate(() => {
    document.hasFocus = () => false;
    dispatchEvent(new Event('blur'));
  });

test('no shell starts until you click or type, and what you type first is not lost', async ({ sift, page }) => {
  await sift.openTerminal();
  await expect(page.locator('#empty').first()).toHaveText('Click or type to start a shell in ~/code/web');
  await expect(page.locator('#where')).toHaveText('~/code/web on main');
  await expect(page.locator('#author')).toHaveText('kim wrote this PR. Its code runs with your rights.');
  await sift.press('Tab');
  await sift.press('Escape');
  expect(await sift.calls('terminal_start')).toEqual([]);
  await page.locator('body').press('l');
  await sift.press('s');
  await expect(text(page)).toContainText('robin web % ls');
  expect(await sift.calls('terminal_start')).toMatchObject([{ n: 1, own: false }]);
  await sift.press('Enter');
  await expect(text(page)).toContainText('ls: made-up answer');
  expect(await typed(sift)).toBe('ls\r');
});

const started = async (sift: Sift, page: Page) => {
  await sift.openTerminal();
  await page.locator('button#empty').click();
  await expect(text(page)).toContainText('robin web %');
};

test('Tab, esc and A belong to the shell, and three keys lead back to Sift', async ({ sift, page }) => {
  await started(sift, page);
  await page.locator('#author').click();
  await page.clock.runFor(300);
  for (const key of ['a', 'Tab', 'Escape', 'Control+c']) await sift.press(key);
  await expect.poll(() => typed(sift)).toBe('a\t\u001b\u0003');
  await sift.press('Meta+k');
  await sift.press('Meta+j');
  await sift.press('Control+`');
  expect((await sift.calls('terminal_pass')).map((c) => c.what)).toEqual(['search', 'fold', 'back']);
  expect(await typed(sift)).toBe('a\t\u001b\u0003');
});

test('while something of Sift stands over it, no key goes through, and its text is still there after', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await page.keyboard.type('one');
  await expect(text(page)).toContainText('% one');
  await change(page, { shows: false });
  await page.keyboard.type('two');
  await paste(page, 'three');
  await change(page, { shows: true });
  await page.keyboard.type('!');
  await expect(text(page)).toContainText('% one!');
  expect(await typed(sift)).toBe('one!');
});

test('while it is hidden, an input method types nothing, and a program still gets its answers', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await change(page, { shows: false });
  await page.locator('.xterm-helper-textarea').evaluate((t: HTMLTextAreaElement) => {
    t.focus();
    const say = (kind: string, data: string) => t.dispatchEvent(new CompositionEvent(kind, { data, bubbles: true }));
    say('compositionstart', '');
    t.value += '你好';
    say('compositionupdate', '你好');
    say('compositionend', '你好');
  });
  await page.clock.runFor(300);
  expect(await typed(sift)).toBe('');
  await page.evaluate(() => window.__fake.world.terminal.says?.('\u001b[6n'));
  await expect.poll(() => typed(sift)).toMatch(/^.\[\d+;\d+R$/);
});

test('a paste shows nothing else than what it runs', async ({ sift, page }) => {
  await started(sift, page);
  await paste(page, 'echo \u202Etxt\u202C\u200B\nmake');
  await expect(sift.dialog('Paste these 2 lines in web?').locator('pre')).toHaveText('echo txt\nmake');
});

test('a paste of more lines is shown first, and only ⌘⏎ or its button runs it', async ({ sift, page }) => {
  await started(sift, page);
  await paste(page, 'echo one');
  await expect.poll(() => typed(sift)).toBe('echo one');
  await paste(page, 'make\u001b[201~\nrm made-up');
  const sheet = sift.dialog('Paste these 2 lines in web?');
  await expect(sheet.locator('pre')).toHaveText('make[201~\nrm made-up');
  // ⏎ is on Cancel.
  await sift.press('Enter');
  await expect(sheet).toHaveCount(0);
  expect(await typed(sift)).toBe('echo one');
  await paste(page, 'one\ntwo');
  await sift.press('Meta+Enter');
  await expect.poll(() => typed(sift)).toBe('echo oneone\rtwo');
});

test('the menu of macOS opens on the text only, because beside it one press on Reload would end every shell', async ({
  sift,
  page,
}) => {
  const opens = (where: string) =>
    page
      .locator(where)
      .evaluate((e) => e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  await sift.openTerminal();
  expect(await opens('button#empty')).toBe(false);
  await page.locator('button#empty').click();
  await expect(text(page)).toContainText('robin web %');
  expect(await opens('#top')).toBe(false);
  expect(await opens('.xterm-screen')).toBe(true);
});

test('closing asks first when something runs, and names it', async ({ sift, page }) => {
  await started(sift, page);
  await page.keyboard.type('sleep 100');
  await sift.press('Enter');
  await expect.poll(() => typed(sift)).toBe('sleep 100\r');
  await page.getByRole('button', { name: 'Close web' }).click();
  const sheet = sift.dialog('This still runs in web. End it?');
  await expect(sheet.locator('pre')).toHaveText('sleep');
  await sift.press('Escape');
  await expect(text(page)).toContainText('sleep 100');
  await page.getByRole('button', { name: 'Close web' }).click();
  await sheet.getByRole('button', { name: /^End it/ }).click();
  await expect(page.locator('button#empty')).toBeVisible();
  expect((await sift.calls('terminal_end')).map((c) => c.sure)).toEqual([false, false, true]);
});

test('each repository has its own shell, and the one of the PR comes to the front', async ({ sift, page }) => {
  await started(sift, page);
  await page.keyboard.type('here');
  await leave(page);
  await change(page, { here: API });
  await expect(page.locator('#empty').first()).toHaveText('Click or type to start a shell in ~/code/api');
  await expect(page.locator('#author')).toHaveText('');
  await page.locator('button#empty').click();
  await expect(page.locator('#tabs span')).toHaveText(['web×', 'api×']);
  await page.getByRole('button', { name: 'web', exact: true }).click();
  await expect(text(page)).toContainText('% here');
});

test('a question ends when you go to another PR, so no paste runs in a shell you do not see', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await paste(page, 'one\ntwo');
  const sheet = sift.dialog('Paste these 2 lines in web?');
  // Under a sheet of Sift nobody sees what they say yes to.
  await change(page, { shows: false });
  await sift.press('Meta+Enter');
  await change(page, { shows: true });
  await expect(sheet).toBeVisible();
  await leave(page);
  await change(page, { here: API });
  await expect(page.locator('#where')).toHaveText('~/code/api on trunk');
  await expect(sheet).toHaveCount(0);
  expect(await typed(sift)).toBe('');
});

test('the folder of a PR is never opened for the PR you went to since, and the shell you had goes on', async ({
  sift,
  page,
}) => {
  const own = { folder: '~/code/web-login', branch: 'login' };
  await sift.openTerminal((w) => {
    w.terminal.here!.own = own;
  });
  await page.locator('button#empty').click();
  await expect(text(page)).toContainText('robin web %');
  await page.keyboard.type('sleep 100');
  await sift.press('Enter');
  await expect.poll(() => typed(sift)).toBe('sleep 100\r');
  await page.getByRole('button', { name: "Go to this PR's folder" }).click();
  const sheet = sift.dialog('This still runs in web. End it?');
  await expect(sheet).toBeVisible();
  const yours = { folder: '~/code/web', branch: 'main' };
  await change(page, {
    here: { ...API, n: 3, repo: 'acme/web', number: 8, yours, own: { folder: '~/code/web-other', branch: 'other' } },
  });
  await expect(page.getByRole('button', { name: "Go to this PR's folder" })).toHaveAttribute(
    'title',
    '~/code/web-other on other',
  );
  await expect(sheet).toHaveCount(0);
  expect((await sift.calls('terminal_end')).map((c) => c.sure)).toEqual([false]);
  expect(await sift.calls('terminal_start')).toHaveLength(1);
});

test('while you type, another PR does not take the shell away, and its own comes once you leave', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await page.keyboard.type('rm -rf ');
  await change(page, { here: API });
  await expect(page.locator('#tabs span')).toHaveText(['web×', 'api']);
  await page.keyboard.type('made-up');
  await sift.press('Enter');
  await expect(text(page)).toContainText('rm -rf made-up: made-up answer');
  expect(await sift.calls('terminal_start')).toHaveLength(1);
  expect(new Set((await sift.calls('terminal_write')).map((c) => c.id))).toEqual(new Set([1]));
  await leave(page);
  await expect(page.locator('#where')).toHaveText('~/code/api on trunk');
});

test('a mark that turns the name of a folder around is written out', async ({ sift, page }) => {
  await sift.openTerminal((w) => {
    w.terminal.here!.yours = { folder: '~/code/\u202Eipa', branch: 'main' };
  });
  await expect(page.locator('body')).toContainText('~/code/[U+202E]ipa on main');
  await expect(page.locator('body')).not.toContainText('\u202E');
});

test('who wrote the code goes by the folder the shell stands in, not by the PR', async ({ sift, page }) => {
  await sift.openTerminal((w) => {
    w.terminal.here!.own = { folder: '~/code/web-login', branch: 'login' };
  });
  const author = page.locator('#author');
  await expect(author).toHaveText('kim wrote this PR. Its code runs with your rights.');
  await page.getByRole('button', { name: "Go to this PR's folder" }).click();
  const theirs = 'kim wrote the code in this folder. It runs with your rights.';
  await expect(author).toHaveText(theirs);
  const mine = { ...API, n: 3, repo: 'acme/web', yours: { folder: '~/code/web', branch: 'main' } };
  await change(page, { here: mine });
  await expect(author).toHaveText(theirs);
  await change(page, { here: { ...mine, n: 4, author: 'lee' } });
  await expect(author).toHaveText(theirs);
  // On another branch it is no longer the code of kim.
  await page.keyboard.type('git switch old');
  await sift.press('Enter');
  await expect(text(page)).toContainText(/switch old[\s\S]*robin web %/);
  await page.clock.runFor(600);
  await expect(author).toHaveText('lee wrote this PR. Its code runs with your rights.');
});

test('when Sift does not know who wrote the code, it says so', async ({ sift, page }) => {
  await sift.openTerminal((w) => Object.assign(w.terminal.here!, { author: null, known: false }));
  await expect(page.locator('#author')).toHaveText(
    'Sift does not know who wrote this PR. Its code runs with your rights.',
  );
});

test('that nobody knows who wrote the code stays with the shell in its folder', async ({ sift, page }) => {
  const own = { folder: '~/code/web-login', branch: 'login' };
  await sift.openTerminal((w) => Object.assign(w.terminal.here!, { author: null, known: false, own }));
  await page.getByRole('button', { name: "Go to this PR's folder" }).click();
  await expect(page.locator('#where')).toHaveText('~/code/web-login on login');
  const said = 'Sift does not know who wrote the code in this folder. It runs with your rights.';
  await expect(page.locator('#author')).toHaveText(said);
  // Your own PR in the same repository, while the shell still stands there.
  const mine = { ...API, n: 4, repo: 'acme/web', number: 8 };
  await change(page, { here: mine });
  await expect(page.locator('#where')).toContainText('login');
  await page.clock.runFor(300);
  await expect(page.locator('#author')).toHaveText(said);
});

test('one press goes to the folder of the PR, and the branch follows what you do', async ({ sift, page }) => {
  await sift.openTerminal((w) => {
    w.terminal.here!.own = { folder: '~/code/web-login', branch: 'login' };
  });
  await page.locator('button#empty').click();
  await expect(text(page)).toContainText('robin web %');
  await page.keyboard.type('git switch old');
  await sift.press('Enter');
  await expect(text(page)).toContainText(/switch old[\s\S]*robin web %/);
  await page.clock.runFor(600);
  await expect(page.locator('#where')).toHaveText('~/code/web on old');
  await page.getByRole('button', { name: "Go to this PR's folder" }).click();
  await expect(page.locator('#where')).toHaveText('~/code/web-login on login');
  expect((await sift.calls('terminal_start')).map((c) => c.own)).toEqual([false, true]);
});

test('without a copy it says so and leads to the setting', async ({ sift, page }) => {
  await sift.openTerminal((w) => {
    Object.assign(w.terminal.here!, { yours: null, problem: 'There is no copy of web in ~/code' });
  });
  await expect(page.getByText('There is no copy of web in ~/code')).toBeVisible();
  await sift.press('l');
  await page.getByRole('button', { name: 'Say where it is' }).click();
  expect((await sift.calls('terminal_pass')).map((c) => c.what)).toEqual(['settings']);
  expect(await sift.calls('terminal_start')).toEqual([]);
});

test('a shell that ends says so, and starts again only when you ask', async ({ sift, page }) => {
  await started(sift, page);
  await page.keyboard.type('exit');
  await sift.press('Enter');
  await expect(text(page)).toContainText('The shell has ended.');
  await page.keyboard.type('ls');
  expect(await sift.calls('terminal_start')).toHaveLength(1);
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('button', { name: 'Start again' })).toBeHidden();
  expect(await sift.calls('terminal_start')).toHaveLength(2);
});

test('what a program writes opens no link, takes no clipboard and names no window', async ({ sift, page }) => {
  await started(sift, page);
  await page.evaluate(() => {
    Object.assign(window, { open: () => Object.assign(window, { wrong: 'opened' }) });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Object.assign(window, { wrong: 'copied' }) },
    });
  });
  for (const code of ['0;made-up title', '52;c;bWFkZS11cA==', '8;;https://example.com']) {
    await page.keyboard.type(`say ${code}`);
    await sift.press('Enter');
  }
  await expect(text(page)).toContainText('made-up link');
  const link = (await page.getByText('made-up link').first().boundingBox())!;
  await page.mouse.click(link.x + 4, link.y + 4);
  expect(await page.title()).toBe('Terminal');
  expect(await page.evaluate(() => (window as { wrong?: string }).wrong)).toBeUndefined();
});

test('whose code you run is there in full, however narrow the panel gets', async ({ sift, page }) => {
  await started(sift, page);
  const author = page.locator('#author');
  for (const width of [1100, 450, 700, 320]) {
    await page.setViewportSize({ width, height: 250 });
    await expect(author).toHaveText('kim wrote this PR. Its code runs with your rights.');
    const [line, room] = await Promise.all([author.boundingBox(), page.locator('#room').boundingBox()]);
    expect(line!.y + line!.height, `${width} wide`).toBeLessThanOrEqual(room!.y + 1);
    expect(await author.evaluate((e) => e.scrollWidth <= e.clientWidth), `${width} wide`).toBe(true);
  }
});

test('it follows the look of Sift, and fits its box', async ({ sift, page }) => {
  await started(sift, page);
  const cols = async () => ((await sift.calls('terminal_size')).at(-1)?.size as { cols: number }).cols;
  await page.setViewportSize({ width: 700, height: 300 });
  await expect.poll(cols).toBeLessThan(100);
  const before = await cols();
  await change(page, { look: { dark: false, code: 18, text: 18 } });
  await expect.poll(cols).toBeLessThan(before);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});

const line = (page: Page, over: object = {}) =>
  page.evaluate((detail) => void dispatchEvent(new CustomEvent('made-up line', { detail })), {
    n: 1,
    own: false,
    text: 'gh stack rebase',
    ...over,
  });

test('a line from Sift is only typed, and you press Enter', async ({ sift, page }) => {
  await sift.openTerminal();
  await line(page, { text: 'gh stack rebase\r\n' });
  await expect(text(page)).toContainText('% gh stack rebase');
  expect(await typed(sift)).toBe('gh stack rebase ');
  await expect(text(page)).not.toContainText('made-up answer');
  await sift.press('Enter');
  await expect(text(page)).toContainText('made-up answer');
});

test('it goes into a shell that nobody typed in, and in any other one it asks for a new one', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await line(page);
  await expect(text(page)).toContainText('% gh stack rebase');
  expect(await sift.calls('terminal_start')).toHaveLength(1);
  // The shell may stand in another folder by now, or have half a command in it.
  const before = await typed(sift);
  await line(page);
  const ask = page.getByRole('dialog');
  await expect(ask).toContainText('Start a new one in ~/code/web');
  await sift.press('Escape');
  expect(await typed(sift)).toBe(before);
  await line(page);
  await sift.press('Meta+Enter');
  await expect.poll(() => sift.calls('terminal_start')).toHaveLength(2);
  await expect.poll(() => typed(sift)).toBe(`${before}gh stack rebase`);
});

test('a line for a PR you have left is not typed', async ({ sift, page }) => {
  await started(sift, page);
  await line(page, { n: 7 });
  await page.clock.runFor(500);
  expect(await typed(sift)).toBe('');
});

test('a program that still runs is not called ended when you leave the question about it', async ({ sift, page }) => {
  await started(sift, page);
  await page.keyboard.type('sleep 100');
  await sift.press('Enter');
  await line(page);
  await expect(page.getByRole('dialog')).toContainText('Start a new one');
  await sift.press('Meta+Enter');
  await expect(page.getByRole('dialog')).toContainText('This still runs');
  await change(page, { shows: false });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await change(page, { shows: true });
  await expect(text(page)).not.toContainText('The shell has ended');
  await expect(page.getByRole('button', { name: 'Start again' })).toBeHidden();
  expect(await sift.calls('terminal_start')).toHaveLength(1);
});

test('a line does not start a shell in the folder of the PR you went to while the old one ended', async ({
  sift,
  page,
}) => {
  await started(sift, page);
  await page.keyboard.type('x');
  await line(page);
  await page.evaluate(() => {
    window.__fake.world.slow.terminal_end = 1_000;
  });
  await sift.press('Meta+Enter');
  await expect.poll(() => sift.calls('terminal_end')).toHaveLength(1);
  await page.evaluate(() => {
    const { terminal } = window.__fake.world;
    terminal.here = { ...terminal.here!, n: 7, number: 77 };
    dispatchEvent(new Event('made-up terminal'));
  });
  await page.clock.runFor(3_000);
  await expect(text(page)).toContainText('The shell has ended');
  expect(await sift.calls('terminal_start')).toHaveLength(1);
  expect(await typed(sift)).toBe('x');
});

test('a shell that only got answers of the terminal still takes a line of Sift', async ({ sift, page }) => {
  await started(sift, page);
  await page.evaluate(() => window.__fake.world.terminal.says?.('\u001b[c\u001b[6n'));
  await expect.poll(() => typed(sift)).toMatch(/R$/);
  await line(page);
  await expect.poll(() => typed(sift)).toMatch(/gh stack rebase$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
