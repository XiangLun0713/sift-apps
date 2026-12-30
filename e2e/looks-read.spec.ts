import type { Page } from '@playwright/test';
import { contrasts } from './eye';
import { expect, type Sift, test } from './sift';

/** As bad as `clean` lets through: every ground and text alike, and as much backdrop as there can be. */
const wild = (theme: 'light' | 'dark', side: string, bright: string) => ({
  own: [
    {
      id: 'own-3f0c1d7e-0000-4000-8000-0123456789ab',
      name: 'Wild',
      for: theme,
      colours: Object.fromEntries(
        'win side src raise ink mid dim low med high addbg delbg addn deln addmark delmark kw str com num found foundink'
          .split(' ')
          .map((n) => [n, side]),
      ),
      corners: [16, 16, 16],
      room: 125,
      back: { gradient: { colours: [bright, bright], angle: 0 }, art: { emoji: ['⬛', '⬜'] } },
      shine: 40,
    },
  ],
  light: 'own-3f0c1d7e-0000-4000-8000-0123456789ab',
  dark: 'own-3f0c1d7e-0000-4000-8000-0123456789ab',
});
/** The weakest contrast of the words in these. What shines through is taken once as black and once as white. */
async function weakest(page: Page, where: string) {
  const all = await contrasts(page, where, [0, 255]);
  return { count: all.length, ...all.toSorted((a, b) => a.ratio - b.ratio)[0] };
}
const reads = async (page: Page, where: string, what: string) => {
  const { ratio, text, count } = await weakest(page, where);
  expect(count, `words in ${what}`).toBeGreaterThan(0);
  expect(ratio, `${what}: ${text}`).toBeGreaterThanOrEqual(4.4);
};
const go = async (sift: Sift, page: Page, looks: unknown, theme: string) => {
  await page.addInitScript(
    ([all, t]) => {
      localStorage.setItem('sift.looks', JSON.stringify(all));
      localStorage.setItem('sift.theme', JSON.stringify(t));
    },
    [looks, theme] as const,
  );
  await sift.open();
  await expect(page.locator('#backdrop')).toHaveCount(1);
};

for (const [theme, one, bright] of [
  ['dark', '#808080', '#ffffff'],
  ['light', '#7f7f7f', '#000000'],
  ['dark', '#0000ff', '#00ff00'],
  ['light', '#ffff00', '#ff00ff'],
] as const)
  test(`the wildest ${theme} look, all in ${one}, can be read`, async ({ sift, page }) => {
    await go(sift, page, wild(theme, one, bright), theme);
    await sift.pick('Change sign-in');
    for (const [where, what] of [
      ['.pf.high, .pf.no', 'a high risk'],
      ['#act', 'the bar with Approve'],
      ['#rows', 'the list'],
      ['#brief h1, #brief p', 'the brief'],
      ['#diff .l2', 'the code'],
      ['#bar', 'the title bar'],
    ] as const)
      await reads(page, where, what);
    // What decides stands on a solid ground.
    const solid = (at: string) => page.locator(at).evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await solid('#act')).toMatch(/^rgb\(/);
    await sift.press('Meta+k');
    await reads(page, 'dialog', 'the search');
    expect(await solid('dialog')).toMatch(/^rgb\(/);
  });
