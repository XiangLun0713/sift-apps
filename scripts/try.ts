/**
 * What a pet on the desktop costs: `bun scripts/pet-cost.ts . ../other-checkout` builds Sift from each folder and gives
 * the processor use of all of it without a pet, and while one walks, sits and sleeps. Only on a Mac, and it takes the
 * pointer lying still for some minutes. The Sift it builds has a name of its own, so yours is left alone.
 */
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $, sleep } from 'bun';
import { median } from './speed';

/** What the pet does in each part of a round. The dice that it throws decide that, and these are loaded. */
const OFF = '[data-does] .petart, [data-does] .petart * { animation: none !important }';
const only = (keep: string) => `[data-does] .petart *:not(${keep}) { animation: none !important }`;
export const PARTS = [
  { name: 'no pet', dice: 0, out: false, windows: false, css: '', fps: 0 },
  { name: 'sleeps', dice: 0.95, out: true, windows: false, css: '', fps: 0 },
  { name: 'sleeps, nothing moves', dice: 0.95, out: true, windows: false, css: OFF, fps: 0 },
  { name: 'sleeps, only tail', dice: 0.95, out: true, windows: false, css: only('.tail'), fps: 0 },
  { name: 'walks, only glide', dice: 0.5, out: true, windows: false, css: OFF, fps: 0 },
  {
    name: 'sits, steps(8) css',
    dice: 0.7,
    out: true,
    windows: false,
    css: '[data-does] .petart * { animation-timing-function: steps(8) !important }',
    fps: 0,
  },
  { name: 'sits, 2 parts by js at 5', dice: 0.7, out: true, windows: false, css: OFF, fps: 5 },
  { name: 'sits, 2 parts by js at 12', dice: 0.7, out: true, windows: false, css: OFF, fps: 12 },
  { name: 'sits, 2 parts by js at 30', dice: 0.7, out: true, windows: false, css: OFF, fps: 30 },
];
/** Seconds for one part. At first the pet may still finish what it did before, so that is not counted. */
const PART = 30;
const SETTLES = 12;
const COUNTS = 16;
/** By the clock, so that the script and the pages know it without talking to each other. */
export const partAt = (ms: number) => Math.floor(ms / 1000 / PART) % PARTS.length;

/** `ps` writes minutes and seconds, with hours and days before them for a process that ran long. */
export const seconds = (time: string) =>
  time.split(/[:-]/).reduce((all, n, i, { length }) => all * (length - i === 3 ? 24 : 60) + Number(n), 0);

/** One line of a table for each part. */
export function table(names: string[], found: number[][][]) {
  const head = ['', ...names.flatMap((n) => [n, 'more than no pet'])];
  const mid = found.map((parts) => parts.map(median));
  const rows = PARTS.map(({ name }, p) => [
    name,
    ...mid.flatMap((m) => [m[p]!.toFixed(1), p ? (m[p]! - m[0]!).toFixed(1) : '']),
  ]);
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
}

/** Runs before Sift in each of its windows: it loads the dice, and lets the pet out by itself, without signing in. */
const page = `
const PARTS = ${JSON.stringify(PARTS)};
const part = () => PARTS[Math.floor(Date.now() / 1000 / ${PART}) % PARTS.length];
Math.random = () => part().dice;
const { matchMedia } = window;
window.matchMedia = (q) => matchMedia.call(window, q.includes('reduced-motion') ? 'not all' : q);
if (location.hash === '#pet') {
  let was, t, n = 0;
  setInterval(() => {
    const now = part();
    if (now === was) return;
    was = now;
    let el = document.getElementById('try') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'try' }));
    el.textContent = now.css;
    clearInterval(t);
    if (now.fps) t = setInterval(() => {
      n++;
      const s = Math.sin((n / now.fps) * 4);
      const tail = document.querySelector('.tail'), all = document.querySelector('.all');
      if (tail) tail.style.transform = 'rotate(' + s * 10 + 'deg)';
      if (all) all.style.transform = 'scaleY(' + (0.98 + s * 0.017) + ')';
    }, 1000 / now.fps);
  }, 500);
}
if (location.hash !== '#pet') {
  let was;
  setInterval(() => {
    const now = part();
    if (now === was) return;
    was = now;
    const look = { name: 'Kopi', kind: 'parts', body: '#f0b445', mark: '#fff1cf', ears: 'cat', tail: 'curl', coat: 'plain', eyes: 'dot', wear: 'none' };
    const pet = { look, stays: false, count: 0, says: 0, text: '', opens: false, theme: 'dark', size: 13, everywhere: true, windows: now.windows };
    window.__TAURI_INTERNALS__.invoke('set_pet', { pet: now.out ? pet : null });
  }, 500);
}
`;

async function build(folder: string, n: number) {
  const web = join(tmpdir(), `sift-pet-cost-${n}`);
  rmSync(web, { recursive: true, force: true });
  await $`bun scripts/ui.ts build`.cwd(folder).quiet();
  cpSync(join(folder, 'dist'), web, { recursive: true });
  writeFileSync(join(web, 'loaded.js'), page);
  const index = join(web, 'index.html');
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', '<head><script src="/loaded.js"></script>'));
  // A virtual Mac often has less motion turned on, and then a pet never walks.
  for (const name of readdirSync(web).filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(join(web, name), 'utf8');
    writeFileSync(join(web, name), css.replaceAll(/prefers-reduced-motion:\s*no-preference/g, 'min-width:0'));
  }
  const config = {
    ...{ productName: `Sift pet ${n}`, identifier: `dev.sift.pet-cost-${n}` },
    build: { beforeBuildCommand: '', frontendDist: web },
    bundle: { macOS: { signingIdentity: '-' } },
    plugins: { 'deep-link': { desktop: { schemes: [`sift-pet-cost-${n}`] } } },
  };
  await $`bunx tauri build --debug --bundles app --config ${JSON.stringify(config)}`.cwd(folder);
  const target = process.env.CARGO_TARGET_DIR ?? join(folder, 'src-tauri/target');
  const app = join(tmpdir(), `sift-pet-cost-${n}.app`);
  rmSync(app, { recursive: true, force: true });
  await $`ditto ${join(target, 'debug/bundle/macos', `Sift pet ${n}.app`)} ${app}`;
  return app;
}

/** The app and WebKit's processes that work for it. macOS starts those by itself, so their parent says nothing. */
async function processes(app: string) {
  const { dlopen } = await import('bun:ffi');
  const { symbols } = dlopen('/usr/lib/libSystem.B.dylib', {
    responsibility_get_pid_responsible_for_pid: { args: ['i32'], returns: 'i32' },
  });
  const all = (await $`ps -axo pid=,comm=`.text()).split('\n').map((l) => l.trim().split(/\s+(.*)/));
  const main = Number(all.find(([, path]) => path?.startsWith(app) || path?.startsWith(`/private${app}`))?.[0]);
  if (!main) throw new Error(`${app} does not run`);
  return all
    .map(([pid]) => Number(pid))
    .filter((p) => p && symbols.responsibility_get_pid_responsible_for_pid(p) === main);
}
const used = async (pids: number[]) =>
  (await $`ps -o time= -p ${pids.join(',')}`.nothrow().text())
    .trim()
    .split('\n')
    .reduce((all, time) => all + seconds(time.trim()), 0);

const sampled = new Set<number>();
/** Per cent of one core, for each part of one round. */
async function round(app: string) {
  await $`open -n ${app}`;
  const found: number[] = [];
  const screen: number[] = [];
  const server = [Number(await $`pgrep -x WindowServer`.text())];
  const now = Date.now();
  // It starts a little before the first part, wherever the clock is.
  let next = (Math.floor(now / 1000 / PART) + 1) * PART * 1000;
  for (const _ of PARTS) {
    await sleep(next + SETTLES * 1000 - Date.now());
    const part = partAt(Date.now());
    const pids = await processes(app);
    const was = new Map<number, number>();
    for (const p of pids) was.set(p, await used([p]));
    const [from, a, s] = [performance.now(), await used(pids), await used(server)];
    await sleep(COUNTS * 1000);
    const [b, t, gone] = [await used(pids), await used(server), (performance.now() - from) / 1000];
    const each = await Promise.all(
      pids.map(
        async (p) =>
          `${(await $`ps -o comm= -p ${p}`.nothrow().text()).trim().split('/').pop()} ${((((await used([p])) - (was.get(p) ?? 0)) / gone) * 100).toFixed(1)}`,
      ),
    );
    console.log(`  ${PARTS[part]!.name}: ${each.join(', ')}`);
    if ([1, 4, 8].includes(part) && !sampled.has(part)) {
      sampled.add(part);
      await Promise.all(pids.map((p) => $`sample ${p} 1 -file out/sample-${part}-${p}.txt`.nothrow().quiet()));
    }
    found[part] = ((b - a) / gone) * 100;
    screen[part] = ((t - s) / gone) * 100;
    next += PART * 1000;
  }
  await $`pkill -f ${`${app}/Contents/MacOS`}`.nothrow();
  await sleep(1000);
  return { found, screen };
}

if (import.meta.main) {
  if (process.platform !== 'darwin') throw new Error('This measures the app itself, so it needs a Mac');
  const rounds = Number(process.env.ROUNDS ?? 3);
  const folders = process.argv.slice(2);
  if (!folders.length) folders.push('.');
  const apps: string[] = [];
  for (const [n, folder] of folders.entries()) apps.push(await build(resolve(folder), n));
  const found = apps.map(() => PARTS.map((): number[] => []));
  const screen = apps.map(() => PARTS.map((): number[] => []));
  // In turns, so that what else the Mac does falls on all of them.
  for (let r = 0; r < rounds; r++)
    for (const [n, app] of apps.entries()) {
      const got = await round(app);
      for (const p of PARTS.keys()) {
        found[n]![p]!.push(got.found[p]!);
        screen[n]![p]!.push(got.screen[p]!);
      }
      console.log(`${folders[n]}, round ${r + 1}: ${got.found.map((x) => x.toFixed(1)).join(', ')}`);
    }
  console.log(`\nAll of Sift, in per cent of one core:\n\n${table(folders, found)}`);
  console.log(`\nWindowServer, which puts every app on the screen:\n\n${table(folders, screen)}`);
}
