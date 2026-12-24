/** Everything that must hold before a change goes in. `--fast` leaves out the slow half, for the commit hook. */
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const rust = ['--manifest-path', 'src-tauri/Cargo.toml'];
type Job = [name: string, ...steps: string[][]];
const FAST: Job[] = [
  ['types', ['bunx', 'tsc', '--noEmit']],
  ['lint', ['bun', 'scripts/lint.ts']],
  ['rules', ['bun', 'scripts/rules.ts']],
  ['unit tests', ['bun', 'test', 'src', 'scripts']],
  ['rust format', ['cargo', 'fmt', ...rust, '--check']],
];
const SLOW: Job[] = [
  ['rust', ['cargo', 'clippy', ...rust, '--all-targets', '--', '-D', 'warnings'], ['cargo', 'test', ...rust]],
  ['screen tests', ['bunx', 'vite', 'build'], ['bunx', 'playwright', 'test']],
];

async function run([name, ...steps]: Job) {
  const from = Date.now();
  for (const step of steps) {
    const p = Bun.spawn(step, { cwd: root, stdout: 'pipe', stderr: 'pipe' });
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

const done = await Promise.all((process.argv.includes('--fast') ? FAST : [...FAST, ...SLOW]).map(run));
if (done.includes(false)) process.exit(1);
