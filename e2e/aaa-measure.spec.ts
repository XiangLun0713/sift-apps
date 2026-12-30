import { test } from './sift';

const PLAIN = '{"own":[],"light":"sift-light","dark":"sift-dark"}';
const FONTS = ':root{--sans:sans-serif!important;--serif:serif!important;--mono:monospace!important}';
const KINDS: [string, string, string][] = [
  ['plain', PLAIN, ''],
  ['sand', '', ''],
  ['no backdrop', '', '#backdrop{display:none!important}'],
  ['flat backdrop', '', '.backing{background:#222!important}'],
  ['own layer', '', '#backdrop{will-change:transform}'],
  ['solid panels', '', ':root{--lit-win:#0d0d0e!important;--lit-side:#0d0d0e!important;--lit-src:#0c0c0d!important}'],
  ['no fonts', '', FONTS],
  ['no radius', '', '*{border-radius:0!important}'],
];
// Temporary: it only says which part of a look costs time in WebKit.
test('measure', async ({ browser, baseURL }, info) => {
  test.setTimeout(280_000);
  const { Sift } = await import('./sift');
  const out: string[] = [];
  for (let round = 1; round <= 3; round++)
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
      const a = Date.now();
      await sift.open();
      await sift.pick('Add a long table');
      const b = Date.now();
      const frames = await page.evaluate(async () => {
        const at = performance.now();
        const pane = document.getElementById('diff')!;
        for (let i = 0; i < 40; i++) {
          pane.scrollTop = (i % 20) * 60;
          await new Promise((r) => requestAnimationFrame(r));
        }
        return Math.round(performance.now() - at);
      });
      out.push(`R ${round} ${name}: open ${b - a}, forty frames ${frames}`);
      await context.close();
    }
  throw new Error(`\n${out.toSorted().join('\n')}`);
});
