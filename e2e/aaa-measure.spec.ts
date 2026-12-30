import { expect, Sift, test } from './sift';

const PLAIN = '{"own":[],"light":"sift-light","dark":"sift-dark"}';
const KINDS: [string, string, string][] = [
  ['plain', PLAIN, ''],
  ['sand', '', ''],
  ['no backdrop', '', '#backdrop{display:none!important}'],
  ['no blur', '', '*{filter:none!important}'],
  ['no radius', '', '*{border-radius:0!important}'],
];
// Temporary: it only says where the time goes at the foot of the notes in WebKit.
test('measure', async ({ browser, baseURL }, info) => {
  test.setTimeout(280_000);
  const out: string[] = [];
  for (let round = 1; round <= 2; round++)
    for (const [name, looks, css] of KINDS) {
      const context = await browser.newContext({ ...info.project.use, baseURL });
      const page = await context.newPage();
      await page.addInitScript(
        ([l, c]) => {
          if (l) localStorage.setItem('sift.looks', l);
          addEventListener('DOMContentLoaded', () => {
            const s = document.createElement('style');
            s.textContent = c!;
            document.head.append(s);
          });
        },
        [looks, css] as const,
      );
      const sift = new Sift(page);
      const all: number[] = [];
      let at = Date.now();
      const lap = () => {
        all.push(Date.now() - at);
        at = Date.now();
      };
      await sift.open();
      lap();
      await sift.settings("What's new");
      const foot = page.locator('.n-onward');
      await expect(foot.getByRole('button')).toHaveCount(1);
      lap();
      while (await foot.getByRole('button', { name: /^Older/ }).count()) {
        await foot.getByRole('button', { name: /^Older/ }).click();
        lap();
      }
      await foot.getByRole('button', { name: /^Newer/ }).boundingBox();
      lap();
      out.push(`R ${round} ${name}: ${all.join(' ')}`);
      await context.close();
    }
  throw new Error(`\n${out.toSorted().join('\n')}`);
});
