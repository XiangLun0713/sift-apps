import { expect, test } from 'bun:test';
import { everything, needed, rustJobs, screens, withoutGit } from './check';

test('a check started by a hook never works on this repository through git', () => {
  expect(withoutGit({ GIT_DIR: '/repo/.git', GIT_INDEX_FILE: 'index', PATH: '/bin' })).toEqual({ PATH: '/bin' });
});

const MAC = { mac: true, webkit: true, tauri: true };
const LINUX = { mac: false, webkit: true, tauri: true };
const BARE = { mac: false, webkit: false, tauri: false };
const names = ({ stages }: { stages: { name: string }[][] }) => stages.flat().map((j) => j.name);

test('everything on a Mac leaves nothing out, and the speed test runs alone', () => {
  expect(names(everything(MAC))).toEqual(
    expect.arrayContaining(['types', 'rust format', 'rust', 'screen tests', 'speed']),
  );
  expect(everything(MAC).left).toEqual([]);
  expect(
    everything(MAC)
      .stages.at(-1)
      ?.map((j) => j.name),
  ).toEqual(['speed']);
});

test('what this machine cannot run is said', () => {
  expect(names(everything(LINUX))).toEqual(expect.arrayContaining(['clippy for the Mac', 'rust tests', 'speed']));
  expect(everything(LINUX).left).toEqual(['the Rust tests that only a Mac can run, which the release runs']);
  expect(names(everything(BARE))).not.toContain('rust tests');
  expect(everything(BARE).left.join()).toContain('the libraries of Tauri');
  expect(everything(BARE).left.join()).toContain('WebKit is not installed');
});

test('Linux reads the Mac code with Clippy', () => {
  const [clippy] = rustJobs(false);
  expect(clippy?.steps[0]).toContain('aarch64-apple-darwin');
});

test('a change runs what it needs, and names the rest', () => {
  const [pet, queue] = ['e2e/pet.spec.ts', 'e2e/queue.spec.ts'];
  const web = needed(MAC, { rust: false, web: true, specs: [] }, [pet], [queue]);
  expect(names(web)).not.toContain('rust');
  expect(names(web)).toContain('packages');
  expect(names(web)).not.toContain('rust packages');
  expect(web.stages.at(-1)?.[0]?.steps.at(-1)).toEqual(['bunx', 'playwright', 'test', pet]);
  expect(web.left).toEqual(['the speed test', '1 more screen test files: queue']);
  const rust = needed(LINUX, { rust: true, web: false, specs: [] }, [], []);
  expect(names(rust)).toEqual(expect.arrayContaining(['rust tests', 'rust packages']));
  expect(names(rust)).not.toContain('screen tests');
  expect(rust.left).toEqual(['the Rust tests that only a Mac can run, which the release runs']);
});

test('a share and a name of the screen tests are checked', () => {
  expect(screens(['e2e/pet.spec.ts'], '2/3').steps.at(-1)).toEqual([
    'bunx',
    'playwright',
    'test',
    'e2e/pet.spec.ts',
    '--shard=2/3',
  ]);
  for (const wrong of ['', '0/3', '4/3', '2']) expect(() => screens([], wrong)).toThrow('is not a share');
  for (const wrong of ['--grep=x', 'e2e/../x.spec.ts', 'src/a.ts'])
    expect(() => screens([wrong])).toThrow('not a screen');
});

test('GitHub uses a Mac only when asked by hand, and a release checks everything on one before it builds', async () => {
  const text = await Bun.file(`${import.meta.dir}/../.github/workflows/check.yml`).text();
  const { jobs, on } = Bun.YAML.parse(text) as {
    on: { workflow_dispatch: { inputs: { mac: { default: boolean } } } };
    jobs: Record<string, { if?: string; needs?: string[]; 'runs-on': string }>;
  };
  const parts = Object.keys(jobs).filter((name) => name !== 'check');
  expect(jobs.check?.needs?.toSorted()).toEqual(parts.toSorted());
  for (const [name, job] of Object.entries(jobs)) if (name !== 'mac') expect(job['runs-on']).toBe('ubuntu-latest');
  expect(jobs.mac?.if).toBe("github.event_name == 'workflow_dispatch' && inputs.mac");
  expect(on.workflow_dispatch.inputs.mac.default).toBe(false);
  const release = await Bun.file(`${import.meta.dir}/../.github/workflows/release.yml`).text();
  const made = (Bun.YAML.parse(release) as { jobs: { release: { 'runs-on': string; steps: { run?: string }[] } } }).jobs
    .release;
  expect(made['runs-on']).toStartWith('macos');
  const runs = made.steps.map((s) => s.run ?? '');
  const at = (what: string) => runs.findIndex((r) => r.includes(what));
  expect(at('bun run check --all')).toBeGreaterThan(-1);
  expect(at('scripts/release.ts')).toBeGreaterThan(at('bun run check --all'));
  expect(at('gh release create')).toBeGreaterThan(at('scripts/release.ts'));
});
