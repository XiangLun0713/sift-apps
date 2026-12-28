import type { Page } from '@playwright/test';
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
/**
 * The weakest contrast of the words in these, with everything that lies under them. What shines through is taken once as
 * black and once as white.
 */
const weakest = (page: Page, where: string) =>
  page.evaluate((at) => {
    type Rgba = [number, number, number, number];
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const read = (css: string): Rgba => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: Rgba, below: Rgba): Rgba =>
      [0, 1, 2, 3].map((i) => (i === 3 ? 1 : top[i]! * top[3] + below[i]! * (1 - top[3]))) as Rgba;
    const light = (c: Rgba) => {
      const [r, g, b] = c.map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let least = { ratio: 21, text: '' };
    let count = 0;
    for (const root of document.querySelectorAll(at)) {
      const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const e = words.currentNode.parentElement!;
        const text = words.currentNode.textContent!.trim();
        if (!text || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        count++;
        const layers: Rgba[] = [];
        for (let up: Element | null = e; up; up = up.parentElement) {
          const c = read(getComputedStyle(up).backgroundColor);
          if (up !== document.body && c[3]) layers.push(c);
          if (c[3] === 1) break;
        }
        for (const behind of [0, 255]) {
          const ground = layers.reduceRight((below, top) => over(top, below), [behind, behind, behind, 1] as Rgba);
          const ink = over(read(getComputedStyle(e).color), ground);
          const [a, b] = [light(ink), light(ground)];
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < least.ratio) least = { ratio, text: `${e.tagName}.${e.className} "${text.slice(0, 40)}"` };
        }
      }
    }
    return { ...least, count };
  }, where);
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
