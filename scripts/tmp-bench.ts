export {};
// bun bench.ts <repo> <label=dist>... ; ENGINE=webkit|chromium
const repo = process.argv[2]!;
const { chromium, webkit } = await import(`${repo}/node_modules/playwright-core/index.mjs`);
const { fakeScript } = await import(`${repo}/e2e/fake.ts`);
const { world } = await import(`${repo}/e2e/world.ts`);
const { far } = await import(`${repo}/e2e/far.ts`);
const { show } = await import(`${repo}/scripts/ui.ts`);
const wk = process.env.ENGINE === 'webkit';
const b = await (wk ? webkit.launch() : chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }));
let port = 4300;
const TRIES = 7;
for (const arg of process.argv.slice(3)) {
  const [label, dist] = arg.split('=');
  const server = show(++port, dist);
  const p = await b.newPage({ viewport: { width: 1512, height: 945 } });
  p.on('pageerror', (e: Error) => console.log('ERR', String(e)));
  p.on('console', (m: { type(): string; text(): string }) => m.type() === 'error' && console.log('CON', m.text()));
  const w = structuredClone(world);
  far(w);
  await p.addInitScript({ content: fakeScript(w) });
  await p.goto(`http://localhost:${port}/`);
  await p.waitForSelector('#rows .row');
  await p.waitForTimeout(1500);
  const out = await p.evaluate(async (TRIES: number) => {
    const painted = () =>
      new Promise((r) =>
        requestAnimationFrame(() => {
          const c = new MessageChannel();
          c.port1.onmessage = () => r(0);
          c.port2.postMessage(0);
        }),
      );
    const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const mid = (a: number[]) => {
      a.sort((x, y) => x - y);
      return +a[a.length >> 1]!.toFixed(0);
    };
    const time = async (f: () => void) => {
      const s = performance.now();
      f();
      await painted();
      return performance.now() - s;
    };
    const rowOf = (t: string) =>
      [...document.querySelectorAll<HTMLElement>('#rows .row')].find((r) => r.textContent!.includes(t))!;
    const key = (k: string) => dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    const d = document.querySelector('#diff')!;
    const opens: number[] = [],
      next: number[] = [],
      scroll: number[] = [];
    for (let i = 0; i < TRIES; i++) {
      rowOf('Tidy the docs').click();
      await rest(500);
      opens.push(await time(() => rowOf('Change sign-in').click()));
      await rest(500);
    }
    const lines = d.querySelectorAll('.l2').length,
      nodes = document.querySelectorAll('*').length;
    for (let i = 0; i < TRIES; i++) {
      next.push(await time(() => key('ArrowRight')));
      await rest(500);
    }
    for (let i = 0; i < 30; i++)
      scroll.push(
        await time(() => {
          d.scrollTop += 700;
        }),
      );
    for (let i = 0; i < 2; i++) {
      d.scrollTop = i ? 0 : 1e9;
      await rest(300);
    }
    return {
      open: mid(opens),
      openMax: Math.round(Math.max(...opens)),
      next: mid(next),
      scroll: mid(scroll),
      scrollMax: Math.round(Math.max(...scroll)),
      lines,
      nodes,
    };
  }, TRIES);
  console.log(wk ? 'webkit' : 'chromium', label, JSON.stringify(out));
  await p.close();
  server.stop(true);
}
await b.close();
