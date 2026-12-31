import type { Page } from '@playwright/test';
import { contrasts, eye } from './eye';
import { WAYS } from './places';
import { expect, test } from './sift';

/** `bun run look` says where the pictures go. */
const PICTURES = process.env.SIFT_LOOK;

for (const theme of ['light', 'dark'])
  for (const [way, { least, go }] of Object.entries(WAYS))
    test(`${way} can be read, pressed and followed with the keyboard, in ${theme}`, async ({ sift, page }) => {
      await page.addInitScript((t) => localStorage.setItem('sift.theme', JSON.stringify(t)), theme);
      const found: Record<string, string[]> = {};
      let places = 0;
      await go(sift, async (at, within) => {
        await page.clock.runFor(1_000);
        places++;
        if (PICTURES)
          await page.screenshot({ path: `${PICTURES}/${theme}/${way}, ${String(places).padStart(2, '0')} ${at}.png` });
        expect((await contrasts(page, within ?? 'body')).length, `words at ${at}`).toBeGreaterThan(3);
        const faults = await eye(page, within);
        if (faults.length) found[at] = faults;
      });
      expect(found).toEqual({});
      expect(places).toBeGreaterThanOrEqual(least);
    });

/** Puts a part on a screen that has no fault, and tells what is found then. */
async function planted(page: Page, html: string, css = '') {
  await page.evaluate(
    ([inside, style]) => {
      document.querySelector('#planted')?.remove();
      const box = document.createElement('div');
      box.id = 'planted';
      box.style.cssText = 'position: fixed; inset: 40px; z-index: 99; padding: 20px; background: var(--win)';
      box.innerHTML = `<style>${style}</style>${inside}`;
      document.body.append(box);
    },
    [html, css] as const,
  );
  return eye(page, '#planted');
}

test('each fault that a look can find is found, and a part without one is left alone', async ({ sift, page }) => {
  await sift.start();
  const good = `<h2>Name</h2><h3>Under it</h3><p>1 file is new</p><button class="btn">Go <kbd>G</kbd></button>
    <div class="seg"><button aria-pressed="true">One</button><button aria-pressed="false">Two</button></div>`;
  expect(await planted(page, good)).toEqual([]);
  const bad: [html: string, css: string, says: RegExp][] = [
    // The letter on a key, which was paler than its colour said, because its key was see-through.
    [good, '#planted kbd { opacity: 0.35 }', /^too pale, [\d.]+: KBD/],
    ['<button class="btn"><svg width="9" height="9"></svg></button>', '', /^no name: <button/],
    ['<input type="text">', '', /^no name: <input/],
    [good, '#planted .seg [aria-pressed=true] { background: none }', /^hard to see which is on/],
    [good, '#planted .btn:focus-visible { outline: 0 }', /^no ring: BUTTON/],
    [
      `<div class="clips">${good}</div>`,
      '.clips { overflow: hidden } .clips .btn { margin: 0 }',
      /^ring cut off \(left/,
    ],
    ['<p>Press `git push` now</p>', '', /^a raw backtick/],
    ['<p>1 files changed</p>', '', /^one of many: “1 files”/],
    ['<h1>Top</h1><h3>Too deep</h3>', '', /^from h1 to h3/],
    [
      '<button class="t">A</button><button class="t">B</button>',
      '.t { width: 14px; height: 14px }',
      /^too small to press/,
    ],
  ];
  for (const [html, css, says] of bad) {
    const found = await planted(page, html, css);
    expect(
      found.some((f) => says.test(f)),
      `${says} in ${JSON.stringify(found)}`,
    ).toBe(true);
  }
});

test('the answers stay where they are when your review gets its first comment', async ({ sift, page }) => {
  let before: unknown;
  await WAYS['a review']!.go(sift, async (at) => {
    if (!/question/.test(at)) return;
    await page.clock.runFor(1_000);
    const box = await sift.brief.getByRole('region', { name: 'Now' }).locator('.do').first().boundingBox();
    before ??= box;
    expect(box, at).toEqual(before);
  });
  expect(before).toBeTruthy();
});
