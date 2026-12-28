/** Everything that must hold before a change goes in. `--fast` leaves out the slow half, for the commit hook. `--web`, `--rust` and `--ios` are the parts CI runs. `--push` is for the push hook. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const rust = ['--manifest-path', 'src-tauri/Cargo.toml'];
type Job = [name: string, ...steps: string[][]];
const FAST: Job[] = [
  ['types', ['bunx', 'tsrs', '--noEmit']],
  ['format', ['bun', 'fmt', '--check']],
  ['lint', ['bun', 'scripts/lint.ts']],
  ['rules', ['bun', 'scripts/rules.ts']],
  ['unit tests', ['bun', 'test', 'src', 'scripts', './phone', './terminal']],
];
const SCREEN: Job = ['screen tests', ['bun', 'scripts/ui.ts', 'build'], ['bunx', 'playwright', 'test']];
/** Measures time, so it runs by itself once everything else is done. */
const SPEED: Job = ['speed', ['bun', 'scripts/ui.ts', 'build'], ['bunx', 'playwright', 'test', '--project', 'speed']];
const FORMAT: Job = ['rust format', ['cargo', 'fmt', ...rust, '--check']];
/** Needs a Mac, because the app uses its alerts and menus. */
const RUST: Job = [
  'rust',
  ['cargo', 'clippy', ...rust, '--all-targets', '--', '-D', 'warnings'],
  ['cargo', 'test', ...rust],
];
const IOS = 'phone/ios';
/** Needs Xcode and XcodeGen, which building Sift itself does not. So it runs only when asked for, and in CI. */
const APPS: Job = [
  'iphone and watch',
  ['swift', 'test', '--package-path', `${IOS}/Core`],
  ['xcodegen', '--spec', `${IOS}/project.yml`],
  [
    ...['xcodebuild', 'build', '-quiet', '-project', `${IOS}/Sift.xcodeproj`, '-scheme', 'Sift'],
    ...['-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', `${IOS}/.build`],
    // Signed for nobody, which is enough for a simulator.
    ...['CODE_SIGN_IDENTITY=-', 'DEVELOPMENT_TEAM='],
  ],
];
/** CI runs the parts on different machines. Without a name, everything but the apps runs. */
const PARTS: Record<string, Job[]> = {
  '--fast': [...FAST, FORMAT],
  '--web': [...FAST, SCREEN, SPEED],
  '--rust': [FORMAT, RUST],
  '--ios': [APPS],
};

/** A Mac runs everything before a push. Elsewhere the Rust side cannot be built, so what is left to GitHub is said out loud. */
export function forPush(mac: boolean, webkit: boolean): { jobs: Job[]; left: string[] } {
  if (mac) return { jobs: [...FAST, FORMAT, RUST, SCREEN, SPEED], left: [] };
  return {
    jobs: webkit ? [...FAST, FORMAT, SCREEN, SPEED] : [...FAST, FORMAT],
    left: [
      'Clippy',
      'the Rust tests',
      ...(webkit ? [] : ['the screen tests and the speed test, because WebKit is not installed']),
    ],
  };
}

/** Inside a hook, git names its repository in the environment. Tests that use git would then work on this one. */
export const withoutGit = (env: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('GIT_')));

async function run([name, ...steps]: Job) {
  const from = Date.now();
  for (const step of steps) {
    const p = Bun.spawn(step, { cwd: root, env: withoutGit(process.env), stdout: 'pipe', stderr: 'pipe' });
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

if (import.meta.main) {
  const part = process.argv[2];
  if (part && part !== '--push' && !(part in PARTS))
    throw new Error(`There is no ${part}, only ${[...Object.keys(PARTS), '--push'].join(', ')}`);
  let jobs = part && part in PARTS ? PARTS[part]! : [...FAST, FORMAT, RUST, SCREEN, SPEED];
  let left: string[] = [];
  if (part === '--push') {
    // Loaded only here, because CI's Mac half runs without the packages.
    const { webkit } = await import('@playwright/test');
    ({ jobs, left } = forPush(process.platform === 'darwin', existsSync(webkit.executablePath())));
  }
  const done = await Promise.all(jobs.filter((j) => j !== SPEED).map(run));
  if (jobs.includes(SPEED)) done.push(await run(SPEED));
  for (const what of left) console.log(`! not run here: ${what}. The check on the pull request runs it`);
  if (done.includes(false)) process.exit(1);
}
