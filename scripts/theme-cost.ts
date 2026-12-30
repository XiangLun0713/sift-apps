/**
 * What the animation of a theme costs: `bun scripts/theme-cost.ts golden-age` builds Sift with a made-up queue and gives the processor
 * and graphics use without it, while it stands still, while it waits for you, and while someone goes through the queue.
 * Only on a Mac. Nothing may cover the window, and the Mac has to be left alone, for two minutes each round. The Sift it
 * builds has a name of its own and never asks GitHub, so yours is left alone.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $, sleep } from 'bun';
import { fakeScript } from '../e2e/fake';
import { processes, used } from './pet-cost';
import { story } from './pictures/story';
import { median } from './speed';

const FROM = join(import.meta.dir, '../marketplace/themes');
const THEMES = readdirSync(FROM).filter((theme) => existsSync(join(FROM, theme, 'theme.json')));
const PAIR = '00000000-0000-4000-8000-000000000000';
const ID = `moving-${PAIR}`;
/** As Sift keeps one that was added. */
function kept(theme: string) {
  const [text, picture] = [readFileSync(join(FROM, theme, 'theme.json'), 'utf8'), join(FROM, theme, 'picture.webp')];
  const { looks } = JSON.parse(text) as { looks: Record<string, object> };
  const own = Object.entries(looks).map(([hour, look], i) => [
    hour,
    { ...look, id: `own-${i}${PAIR.slice(1)}`, pair: PAIR },
  ]);
  return {
    kept: { id: ID, name: theme, text },
    own: Object.fromEntries(own) as Record<string, { id: string }>,
    picture: existsSync(picture) ? `data:image/webp;base64,${readFileSync(picture).toString('base64')}` : null,
  };
}

/** `less` is the part to take away, so that what is left is the theme alone. */
export const PARTS = [
  { name: 'off, at rest', moves: 'off', works: false, less: 0 },
  { name: 'still, at rest', moves: 'still', works: false, less: 0 },
  { name: 'when you act, at rest', moves: 'answers', works: false, less: 0 },
  { name: 'always, at rest', moves: 'always', works: false, less: 0 },
  { name: 'off, going through the queue', moves: 'off', works: true, less: 4 },
  { name: 'when you act, going through the queue', moves: 'answers', works: true, less: 4 },
] as const;
/** Seconds for one part, by the clock, so that the script and the page know it without talking to each other. */
const PART = 20;
const SETTLES = 7;
const COUNTS = 11;

/** Runs before Sift, in a block so that none of its names takes the place of the page's own. */
export const page = (theme: string) => `
{
const { kept, own, picture } = ${JSON.stringify(kept(theme))};
// Sift asks for the same place after this, and waits its turn.
const open = indexedDB.open('sift-moving', 1);
open.onupgradeneeded = () => {
  const [themes, pictures] = ['themes', 'pictures'].map((s) => open.result.createObjectStore(s));
  themes.put(kept, kept.id);
  if (picture) pictures.put(picture, kept.id);
};
open.onsuccess = () => open.result.close();
const PARTS = ${JSON.stringify(PARTS)};
const { now } = Date;
const part = () => Math.floor(now() / 1000 / ${PART}) % PARTS.length;
const { matchMedia } = window;
window.matchMedia = (q) => matchMedia.call(window, q.includes('reduced-motion') ? 'not all' : q);
const mine = part();
localStorage.setItem('sift.world', JSON.stringify(PARTS[mine].moves === 'off' ? [] : [kept.id]));
localStorage.setItem('sift.looks', JSON.stringify({ own: Object.values(own), light: own.light?.id, dark: own.dark?.id }));
localStorage.setItem('sift.theme', JSON.stringify(own.dark ? 'dark' : 'light'));
localStorage.setItem('sift.worldMoves', JSON.stringify(PARTS[mine].moves === 'off' ? 'answers' : PARTS[mine].moves));
setInterval(() => part() !== mine && location.reload(), 250);
if (PARTS[mine].works) {
  const press = (type, key, code = key) =>
    document.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
  // A row down and back, then one approval that is undone, all with the made-up queue.
  const ROUND = [
    [500, () => press('keydown', 'ArrowDown')],
    [1700, () => press('keydown', 'ArrowUp')],
    [3000, () => press('keydown', 'a', 'KeyA')],
    [4300, () => press('keyup', 'a', 'KeyA')],
    [7000, () => press('keydown', 'z', 'KeyZ')],
    [7100, () => press('keyup', 'z', 'KeyZ')],
  ];
  const work = () => ROUND.forEach(([at, run]) => setTimeout(run, at));
  work();
  setInterval(work, 8500);
  setInterval(() => {
    const t = performance.now() / 1000;
    const at = { clientX: innerWidth * (0.3 + 0.2 * Math.sin(t)), clientY: innerHeight * (0.8 + 0.1 * Math.cos(t * 1.3)) };
    dispatchEvent(new PointerEvent('pointermove', at));
  }, 33);
}
}
`;

/** Sift's own page with the made-up queue. Tauri locks the name its page calls Rust by, so the fake one has another. */
export async function dress(from: string, to: string, theme = 'golden-age') {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  const other = (text: string) => text.replaceAll('__TAURI_INTERNALS__', '__SIFT_FAKE__');
  for (const name of readdirSync(to).filter((f) => /^chunk.*\.js$|^index.*\.js$/.test(f)))
    writeFileSync(join(to, name), other(readFileSync(join(to, name), 'utf8')));
  writeFileSync(join(to, 'loaded.js'), `${page(theme)}\n${other(fakeScript(story()))}`);
  const index = join(to, 'index.html');
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', '<head><script src="/loaded.js"></script>'));
}

async function build(theme: string) {
  const root = resolve(import.meta.dir, '..');
  const web = join(tmpdir(), 'sift-theme-cost');
  await $`bun scripts/ui.ts build`.cwd(root).quiet();
  await dress(join(root, 'dist'), web, theme);
  const config = {
    ...{ productName: 'Sift theme trial', identifier: 'dev.sift.theme-cost' },
    build: { beforeBuildCommand: '', frontendDist: web },
    bundle: { macOS: { signingIdentity: '-' } },
    plugins: { 'deep-link': { desktop: { schemes: ['sift-theme-cost'] } } },
  };
  await $`bunx tauri build --debug --bundles app --config ${JSON.stringify(config)}`.cwd(root);
  const target = process.env.CARGO_TARGET_DIR ?? join(root, 'src-tauri/target');
  const app = join(tmpdir(), 'sift-theme-cost.app');
  rmSync(app, { recursive: true, force: true });
  await $`ditto ${join(target, 'debug/bundle/macos/Sift theme trial.app')} ${app}`;
  return app;
}

/** How busy the graphics chip is with everything on this Mac, in per cent. Null when macOS does not say. */
export const busy = (text: string) => {
  const all = [...text.matchAll(/"Device Utilization %"=(\d+)/g)].map((m) => Number(m[1]));
  return all.length ? Math.max(...all) : null;
};

type Found = { sift: number; screen: number; graphics: number | null };
async function round(app: string) {
  await $`open -n ${app}`;
  const server = [Number(await $`pgrep -x WindowServer`.text())];
  const found: Found[] = [];
  let next = (Math.floor(Date.now() / 1000 / PART) + 1) * PART * 1000;
  for (const _ of PARTS) {
    await sleep(next + SETTLES * 1000 - Date.now());
    const part = Math.floor(Date.now() / 1000 / PART) % PARTS.length;
    const pids = await processes(app);
    const [from, a, s] = [performance.now(), await used(pids), await used(server)];
    const graphics: number[] = [];
    for (let i = 0; i < COUNTS; i++) {
      await sleep(from + (i + 1) * 1000 - performance.now());
      const now = busy(await $`ioreg -r -d 1 -w 0 -c IOAccelerator`.nothrow().quiet().text());
      if (now !== null) graphics.push(now);
    }
    const [b, t, gone] = [await used(pids), await used(server), (performance.now() - from) / 1000];
    found[part] = {
      sift: ((b - a) / gone) * 100,
      screen: ((t - s) / gone) * 100,
      graphics: graphics.length ? median(graphics) : null,
    };
    next += PART * 1000;
  }
  await $`pkill -f ${`${app}/Contents/MacOS`}`.nothrow();
  await sleep(1000);
  return found;
}

/** One line of a table for each part, with what the theme adds. */
export function table(rounds: Found[][]) {
  const mid = (p: number, of: keyof Found) => {
    const all = rounds.flatMap((r) => r[p]?.[of] ?? []);
    return all.length ? median(all) : null;
  };
  const say = (n: number | null) => n?.toFixed(1) ?? 'not known';
  const rows = PARTS.map(({ name, less }, p) => [
    name,
    ...(['sift', 'screen', 'graphics'] as const).flatMap((of) => {
      const [here, there] = [mid(p, of), mid(less, of)];
      return [say(here), p === less || here === null || there === null ? '' : say(here - there)];
    }),
  ]);
  const head = ['', 'Sift', 'added', 'WindowServer', 'added', 'graphics chip', 'added'];
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
}

if (import.meta.main) {
  if (process.platform !== 'darwin') throw new Error('This measures the app itself, so it needs a Mac');
  const theme = process.argv[2] ?? 'golden-age';
  if (!THEMES.includes(theme)) throw new Error(`Name one of: ${THEMES.join(', ')}`);
  const app = await build(theme);
  const rounds: Found[][] = [];
  for (let r = 0; r < Number(process.env.ROUNDS ?? 3); r++) {
    rounds.push(await round(app));
    console.log(`Round ${r + 1} is done`);
  }
  console.log(
    `\nSift and WindowServer in per cent of one core, the graphics chip in per cent of all of it:\n\n${table(rounds)}`,
  );
}
