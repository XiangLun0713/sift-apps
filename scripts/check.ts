/**
 * What must hold before a change goes in. By itself it runs what the change needs, and names what it leaves to GitHub.
 * `--all` runs everything, `--fast` is for the commit hook, and `--web`, `--screens 1/3`, `--speed` and `--rust` are the
 * parts that GitHub runs.
 */
import { join } from 'node:path';
import { here, type Pick, pick, since, soon } from './pick';

const root = join(import.meta.dir, '..');
const rust = ['--manifest-path', 'src-tauri/Cargo.toml'];
export type Job = { name: string; steps: string[][]; env?: Record<string, string> };
const FORMAT: Job = { name: 'rust format', steps: [['cargo', 'fmt', ...rust, '--check']] };
const FAST: Job[] = [
  { name: 'types', steps: [['bunx', 'tsrs', '--noEmit']] },
  { name: 'format', steps: [['bun', 'fmt', '--check']] },
  { name: 'lint', steps: [['bun', 'scripts/lint.ts']] },
  { name: 'rules', steps: [['bun', 'scripts/rules.ts']] },
  { name: 'packages', steps: [['bun', 'scripts/packages.ts', '--interface']] },
  { name: 'unit tests', steps: [['bun', 'test', 'src', 'scripts', './terminal']] },
];
const BUILD = ['bun', 'scripts/ui.ts', 'build'];
const PLAYWRIGHT = ['bunx', 'playwright', 'test'];
/** Measures time, so it runs by itself once everything else is done. */
const SPEED: Job = { name: 'speed', steps: [BUILD, [...PLAYWRIGHT, '--project', 'speed']] };

/** How long the screen tests of a check here may take, in seconds of all four workers together. GitHub runs the rest. */
const SOON = 60;

const clippy = (...more: string[]) => ['cargo', 'clippy', ...rust, '--all-targets', ...more, '--', '-D', 'warnings'];
const TESTS = ['cargo', 'test', ...rust];
/** Linux tests with stand-ins for what macOS alone can do (`src-tauri/src/linux/`), and Clippy still reads the Mac code. */
export function rustJobs(mac: boolean): Job[] {
  const packages = { name: 'rust packages', steps: [['bun', 'scripts/packages.ts']] };
  if (mac) return [{ name: 'rust', steps: [clippy(), TESTS] }, packages];
  const empty = join(root, 'scripts/empty-cc.sh');
  const target = 'aarch64_apple_darwin';
  const env = { [`CC_${target}`]: empty, [`CXX_${target}`]: empty, [`AR_${target}`]: empty };
  return [
    { name: 'clippy for the Mac', steps: [clippy('--target', 'aarch64-apple-darwin')], env },
    { name: 'rust tests', steps: [TESTS] },
    packages,
  ];
}

/** Screen tests, all or some of them, and one share of those, such as `1/3`. Each test is in exactly one share. */
export function screens(specs: string[] = [], share?: string): Job {
  const [, n, all] = /^(\d+)\/(\d+)$/.exec(share ?? '1/1') ?? [];
  if (!Number(n) || Number(n) > Number(all))
    throw new Error(`“${share}” is not a share of the screen tests, such as 1/3`);
  const wrong = specs.find((s) => !/^e2e\/[\w-]+\.spec\.ts$/.test(s));
  if (wrong) throw new Error(`“${wrong}” is not a screen test`);
  const tests = [...PLAYWRIGHT, ...specs, ...(share ? [`--shard=${share}`] : [])];
  return { name: ['screen tests', share].filter(Boolean).join(' '), steps: [BUILD, tests] };
}

/** What can run on this machine. */
export type Can = { mac: boolean; webkit: boolean; tauri: boolean };

/** Each stage waits for the one before it, because a busy machine makes screen tests fail and says nothing about speed. */
export function everything({ mac, webkit, tauri }: Can): { stages: Job[][]; left: string[] } {
  const jobs = rustJobs(mac).filter((j) => mac || tauri || j.name !== 'rust tests');
  return {
    stages: [[...FAST, FORMAT, ...jobs], ...(webkit ? [[screens()], [SPEED]] : [])],
    left: [
      ...(mac ? [] : ['the Rust tests that only a Mac can run, which the release runs']),
      ...(mac || tauri ? [] : ['the Rust tests, because the libraries of Tauri are not installed']),
      ...(webkit ? [] : ['the screen tests and the speed test, because WebKit is not installed']),
    ],
  };
}

/** `now` and `later` are the screen tests the change needs. */
export function needed(can: Can, { rust, web }: Pick, now: string[], later: string[]) {
  const all = everything(can);
  const [first, ...rest] = all.stages as [Job[], ...Job[][]];
  const without = rustJobs(can.mac).map((j) => j.name);
  return {
    stages: [
      rust ? first : first.filter((j) => !without.includes(j.name)),
      ...(rest.length && now.length ? [[screens(now)]] : []),
    ],
    left: [
      ...all.left.filter((what) => (what.startsWith('the Rust') ? rust : web)),
      ...(web && can.webkit ? ['the speed test'] : []),
      ...(can.webkit && later.length
        ? [`${later.length} more screen test files: ${later.map((s) => s.slice(4, -8)).join(', ')}`]
        : []),
    ],
  };
}

/** Inside a hook, git names its repository in the environment. Tests that use git would then work on this one. */
export const withoutGit = (env: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('GIT_')));

async function run({ name, steps, env }: Job) {
  const from = Date.now();
  for (const step of steps) {
    const p = Bun.spawn(step, {
      cwd: root,
      env: { ...withoutGit(process.env), ...env },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [out, err, code] = await Promise.all([
      new Response(p.stdout).text(),
      new Response(p.stderr).text(),
      p.exited,
    ]);
    if (code) {
      console.log(`✗ ${name}\n${`${out}\n${err}`.trim().split('\n').slice(-120).join('\n')}\n`);
      return false;
    }
  }
  console.log(`✓ ${name} (${((Date.now() - from) / 1000).toFixed(1)}s)`);
  return true;
}

async function able(): Promise<Can> {
  const { existsSync } = await import('node:fs');
  const { webkit } = await import('@playwright/test');
  const mac = process.platform === 'darwin';
  const tauri = mac || (Bun.which('pkg-config') && Bun.spawnSync(['pkg-config', '--exists', 'webkit2gtk-4.1']).success);
  return { mac, webkit: existsSync(webkit.executablePath()), tauri: Boolean(tauri) };
}

/** The branch this one goes into: of those at GitHub that a pull request can go into, the one it has gone away from least. */
function base(): string | null {
  const git = (...args: string[]) =>
    Bun.spawnSync(['git', ...args], { cwd: root })
      .stdout.toString()
      .trim();
  const names = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/main', 'refs/remotes/origin/testing');
  const away = (name: string) => Number(git('rev-list', '--count', `${name}..HEAD`));
  return (
    names
      .split('\n')
      .filter(Boolean)
      .sort((a, b) => away(a) - away(b))[0] ?? null
  );
}

async function plan(part: string | undefined): Promise<{ stages: Job[][]; left: string[] }> {
  const github = (process.env.SPECS ?? '').split(' ').filter(Boolean);
  if (part === '--fast') return { stages: [[...FAST, FORMAT]], left: [] };
  if (part === '--web') return { stages: [FAST], left: [] };
  if (part === '--rust') return { stages: [[FORMAT, ...rustJobs(process.platform === 'darwin')]], left: [] };
  if (part === '--speed') return { stages: [[SPEED]], left: [] };
  if (part === '--screens') return { stages: [[screens(github, process.argv[3])]], left: [] };
  if (part === '--all') return everything(await able());
  if (part) throw new Error(`There is no ${part}, only --all, --fast, --web, --rust, --speed and --screens`);
  const to = base();
  const changes = to && since(to);
  if (!changes) return everything(await able());
  const { ran, all } = here();
  const wanted = pick(changes, ran, all);
  const { now, later } = soon(
    wanted.specs,
    ran,
    changes.map((c) => c.path),
    SOON,
  );
  return needed(await able(), wanted, now, later);
}

if (import.meta.main) {
  const { stages, left } = await plan(process.argv[2]);
  let good = true;
  for (const jobs of stages) {
    if (good) good = !(await Promise.all(jobs.map(run))).includes(false);
    else console.log(`! not run, because of the above: ${jobs.map((j) => j.name).join(', ')}`);
  }
  for (const what of left) console.log(`! left to GitHub: ${what}`);
  if (!good) process.exit(1);
}
