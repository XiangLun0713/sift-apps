import { faults } from './faults';
import { PLUGIN } from './goods';
import { expect, type Sift, test } from './sift';
import type { World } from './world';

const own = (sift: Sift) => sift.brief.getByRole('region', { name: 'Your own' });
const turn = (sift: Sift) => own(sift).getByLabel('Let me send in my own');
const button = (sift: Sift, name: string) => sift.diff.getByRole('button', { name, exact: true });
const send = (sift: Sift) => button(sift, 'Send');
const tick = (sift: Sift) => sift.diff.getByLabel('All of this may be public');
const all = (sift: Sift) => sift.diff.getByLabel('All that is sent');

test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    if (sessionStorage.getItem('fake.plugins')) return;
    const code = '(pr) => [{ big: pr.files.length }]';
    sessionStorage.setItem('fake.plugins', JSON.stringify([{ name: 'My count', source: code, code }]));
  }),
);

async function open(sift: Sift, change: (w: World) => void = () => {}) {
  await sift.open((w) => {
    w.settings.send = true;
    change(w);
  });
  await sift.settings('Marketplace');
}
/** Fills it in and goes on to what will be sent. */
async function fill(sift: Sift, about = 'It counts files.', icon = '🧮') {
  await own(sift).getByRole('button', { name: 'Send in your own' }).click();
  await sift.diff.getByLabel('Which one').selectOption({ label: 'My count, plugin' });
  await sift.diff.getByLabel('What it does, in one line').fill('Counts the files.');
  await sift.diff.getByLabel(/^Icon/).fill(icon);
  await sift.diff.getByLabel(/^About it/).fill(about);
  await button(sift, 'See what will be sent').click();
}

test('sending in is off until you turn it on', async ({ sift }) => {
  await sift.open();
  await sift.settings('Marketplace');
  await expect(turn(sift)).not.toBeChecked();
  await expect(own(sift).getByRole('button', { name: 'Send in your own' })).toHaveCount(0);
  await turn(sift).click();
  await expect(own(sift).getByRole('button', { name: 'Send in your own' })).toBeVisible();
  expect((await sift.calls('save_settings')).at(-1)).toMatchObject({ next: { send: true } });
  await own(sift).getByRole('button', { name: 'Send in your own' }).click();
  await expect(sift.diff.locator('h1')).toHaveText('Send in your own');
  // Off again, and the form is gone with it.
  await turn(sift).click();
  await expect(sift.diff.locator('h1')).toHaveCount(0);
});

test('a company can turn it off for a Mac, whatever you chose', async ({ sift }) => {
  await open(sift, (w) => {
    w.market.locked = true;
  });
  await expect(turn(sift)).toBeDisabled();
  await expect(turn(sift)).not.toBeChecked();
  await expect(own(sift)).toContainText('Your company turned this off for this Mac');
  await expect(own(sift).getByRole('button')).toHaveCount(0);
});

test('you see all that is sent, say that it may be public, and it leaves after five seconds', async ({ sift }) => {
  await open(sift);
  await fill(sift);
  await expect(sift.diff).toContainText('It becomes an issue in the public repository of Sift.');
  await expect(sift.diff).toContainText('it carries your GitHub name, and you cannot delete it yourself');
  await expect(all(sift)).toContainText(PLUGIN);
  await expect(sift.diff).toContainText('No key was found');
  const seen = await all(sift).textContent();
  await expect(send(sift)).toBeDisabled();
  await tick(sift).check();
  await send(sift).click();
  await expect(sift.toast).toContainText('Sending in My count');
  expect(await sift.calls('send_in')).toEqual([]);

  // Undo brings it back as it was, and nothing left.
  await sift.toast.getByRole('button', { name: /Undo/ }).click();
  await expect(send(sift)).toBeEnabled();
  await sift.wait();
  expect(await sift.calls('send_in')).toEqual([]);

  await send(sift).click();
  await sift.wait();
  await expect(sift.diff).toContainText('It is sent in.');
  const [sent] = await sift.calls('send_in');
  expect(sent!.title).toBe('Marketplace: plugin My count');
  expect(`${sent!.body as string}\n`).toBe(seen);
  await expect(sift.diff.getByRole('link')).toHaveText('https://github.com/acme/sift/issues/12');
});

test('a name from your PRs or a key keeps it here, and there is no way around', async ({ sift }) => {
  await open(sift);
  await fill(sift, 'Made for Globex.\n\nUse ghp_x to sign in.');
  const found = sift.diff.getByRole('alert');
  await expect(found).toContainText('This cannot be sent.');
  await expect(found.getByRole('listitem')).toHaveText([
    /^Line \d+: “globex” is an owner you work with in Sift\.$/,
    /^Line \d+: This looks like a key or a token\.$/,
  ]);
  await expect(all(sift).locator('.bad')).toHaveText([/Made for Globex\./, /ghp_x/]);
  await tick(sift).check();
  await expect(send(sift)).toBeDisabled();
  await expect(sift.diff.getByRole('button', { name: /anyway/i })).toHaveCount(0);
  await button(sift, 'Change it').click();
  // What you wrote is still there.
  await expect(sift.diff.getByLabel(/^About it/)).toHaveValue(/Made for Globex/);
  await sift.diff.getByLabel(/^About it/).fill('It counts.');
  await button(sift, 'See what will be sent').click();
  await tick(sift).check();
  await expect(send(sift)).toBeEnabled();
});

test('a workspace can be sent in, as the code that holds it', async ({ sift, page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('sift.spaces', '{"at":"usual","all":[{"id":"n","name":"Night","holds":["density"]}]}');
    localStorage.setItem('sift.space.n.density', '"compact"');
  });
  await open(sift);
  await own(sift).getByRole('button', { name: 'Send in your own' }).click();
  await sift.diff.getByLabel('Which one').selectOption({ label: 'Night, workspace' });
  await sift.diff.getByLabel('What it does, in one line').fill('Closer lines.');
  await sift.diff.getByLabel(/^Icon/).fill('🌙');
  await sift.diff.getByLabel(/^About it/).fill('For the evening.');
  await button(sift, 'See what will be sent').click();
  await expect(all(sift)).toContainText('A workspace for the marketplace of Sift.');
  await expect(all(sift)).toContainText(/space1-/);
  await tick(sift).check();
  await expect(send(sift)).toBeEnabled();
});

test('Rust has the last word when it is sent', async ({ sift, page }) => {
  await open(sift, (w) => {
    w.market.refuses = 'Nothing was sent. Line 9: This looks like a key or a token.';
  });
  await fill(sift);
  await tick(sift).check();
  await send(sift).click();
  await sift.wait();
  await expect(page.locator('body')).toContainText('Sending in My count failed. Nothing was sent. Line 9');
  await expect(send(sift)).toBeVisible();
});

test('what is wrong with it is said before anyone else sees it', async ({ sift }) => {
  await open(sift);
  await fill(sift, 'x', 'words');
  await expect(sift.diff.getByRole('alert')).toContainText('The icon has to be one emoji');
  await sift.diff.getByLabel(/^Icon/).fill('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>');
  await button(sift, 'See what will be sent').click();
  await expect(sift.diff.getByRole('alert')).toContainText('which an icon cannot have');
  await sift.diff.getByLabel(/^About it/).fill('x'.repeat(41 << 10));
  await button(sift, 'See what will be sent').click();
  await expect(sift.diff.getByRole('alert')).toContainText('over 40 KB');
  expect(await sift.calls('look_over')).toEqual([]);
});

for (const [what, code, says] of [
  ['has an error', '(pr) => [{ big: pr.nothing }]', /Save it in Plugins first\. Its line 1: .*nothing/],
  [
    'is not formatted',
    '(pr) => [\n      { big: pr.files.length }]',
    /Save it in Plugins first\. .*not as Sift formats it/,
  ],
] as const)
  test(`a plugin from elsewhere that ${what} is held back on this Mac`, async ({ sift, page }) => {
    await page.addInitScript((text) => {
      const one = { name: 'My count', source: text, code: text, state: 'unchecked' };
      sessionStorage.setItem('fake.plugins', JSON.stringify([one]));
    }, code);
    await open(sift);
    await fill(sift);
    await expect(sift.diff.getByRole('alert')).toContainText(says);
    await expect(all(sift)).toHaveCount(0);
    expect(await sift.calls('look_over')).toEqual([]);
  });

test('the name of an item by someone else is not taken', async ({ sift }) => {
  await open(sift, (w) => {
    const one = w.market.items[0]!;
    const said = { ...JSON.parse(one.files['item.json']!), name: 'My count' };
    w.market.items[0] = { ...one, folder: 'my-count', files: { ...one.files, 'item.json': JSON.stringify(said) } };
  });
  await fill(sift);
  await expect(sift.diff.getByRole('alert')).toContainText('kim has one with this name in the marketplace');
});

test('sending in fits the smallest window with the largest text', async ({ sift, page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.addInitScript(() => localStorage.setItem('sift.text', '18'));
  await open(sift);
  await own(sift).getByRole('button', { name: 'Send in your own' }).click();
  expect(await faults(page)).toEqual([]);
  await fill(sift, 'word'.repeat(80));
  await expect(sift.diff).toContainText('No key was found');
  expect(await faults(page)).toEqual([]);
  expect(await sift.diff.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
});
