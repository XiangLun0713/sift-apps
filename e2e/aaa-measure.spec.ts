import { test } from './sift';

const PLAIN = '{"own":[],"light":"sift-light","dark":"sift-dark"}';
const G = 'linear-gradient(135deg,#ffffff,#55554f,#000000)';
const KINDS: [string, string, string][] = [
  ['plain', PLAIN, ''],
  ['sand', '', ''],
  ['absolute', '', '#backdrop{position:absolute!important}'],
  ['absolute no z', '', '#backdrop{position:absolute!important;z-index:auto!important}#root{position:relative}'],
  ['on html', '', `#backdrop{display:none!important}html{background:${G}!important}body{background:none!important}`],
  ['on body', '', `#backdrop{display:none!important}body{background:${G}!important}`],
  ['on root', '', `#backdrop{display:none!important}#root{background:${G}!important}`],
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
