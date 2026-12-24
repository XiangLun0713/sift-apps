/** Everything that must hold before a change goes in. `--fast` leaves out the slow half, for the commit hook. `--web` and `--rust` are the halves CI runs. */
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const rust = ['--manifest-path', 'src-tauri/Cargo.toml'];
type Job = [name: string, ...steps: string[][]];
const FAST: Job[] = [
  ['types', ['bunx', 'tsc', '--noEmit']],
  ['lint', ['bun', 'scripts/lint.ts']],
  ['rules', ['bun', 'scripts/rules.ts']],
  ['unit tests', ['bun', 'test', 'src', 'scripts']],
];
const SCREEN: Job = ['screen tests', ['bunx', 'vite', 'build'], ['bunx', 'playwright', 'test']];
const FORMAT: Job = ['rust format', ['cargo', 'fmt', ...rust, '--check']];
/** Needs a Mac, because the app uses its alerts and menus. */
const RUST: Job = [
  'rust',
  ['cargo', 'clippy', ...rust, '--all-targets', '--', '-D', 'warnings'],
  ['cargo', 'test', ...rust],
];
/** CI runs the two halves on different machines. Without a name, everything runs. */
const PARTS: Record<string, Job[]> = {
  '--fast': [...FAST, FORMAT],
  '--web': [...FAST, SCREEN],
  '--rust': [FORMAT, RUST],
};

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
  if (part && !(part in PARTS)) throw new Error(`There is no ${part}, only ${Object.keys(PARTS).join(', ')}`);
  const done = await Promise.all((part ? PARTS[part]! : [...FAST, FORMAT, RUST, SCREEN]).map(run));
  if (done.includes(false)) process.exit(1);
}
