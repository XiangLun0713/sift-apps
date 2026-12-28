/**
 * Counts what others wrote and Sift stands on. The counts in quality/packages.json may only go down: `--lower` writes
 * the lower ones, and nothing raises them. `--interface` leaves out the Rust side, which needs cargo.
 */
import { join } from 'node:path';
import { type Counts, lowered, over, under } from './lint';

type Its = { dependencies?: Record<string, string>; optionalDependencies?: Record<string, string> };
type Lock = {
  workspaces: { '': { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } };
  packages: Record<string, [string, string, Its?, ...unknown[]]>;
};

/** Packages with all they bring. Those for one kind of machine only are left out, so the count is the same everywhere. */
function brought({ packages }: Lock, names: string[]): Set<string> {
  const found = new Set<string>();
  const add = (name: string, by: string) => {
    // Bun writes a second version of a package below the one that wants it.
    const key = packages[`${by}/${name}`] ? `${by}/${name}` : name;
    if (found.has(key)) return;
    const its = packages[key];
    if (!its) throw new Error(`bun.lock does not know ${name}`);
    found.add(key);
    for (const next of Object.keys(its[2]?.dependencies ?? {})) add(next, key);
  };
  for (const name of names) add(name, '');
  return found;
}

export function ofInterface(lock: Lock): Counts {
  const { dependencies = {}, devDependencies = {} } = lock.workspaces[''];
  const ships = brought(lock, Object.keys(dependencies));
  const all = brought(lock, [...Object.keys(dependencies), ...Object.keys(devDependencies)]);
  return { interface: ships.size, tools: all.size - ships.size };
}

/** Each line of `cargo tree` is a package with its version. Sift itself, which has a path, is none. */
export const ofRust = (tree: string): Counts => ({
  rust: new Set(tree.split('\n').filter((l) => /^\S+ v\S+/.test(l) && !l.includes('(/'))).size,
});

/** What an app for a Mac is built from. Macros run while building and bring other packages on a Mac than on Linux. */
const TREE = [
  'tree',
  '--locked',
  '--target',
  'aarch64-apple-darwin',
  '-e',
  'normal,no-proc-macro',
  '--prefix',
  'none',
  '--no-dedupe',
];

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const file = Bun.file(join(root, 'quality/packages.json'));
  const allowed = (await file.json()) as Counts;
  // It is JSON with commas at the end, which Bun reads as JSONC.
  const now = ofInterface(Bun.JSONC.parse(await Bun.file(join(root, 'bun.lock')).text()) as Lock);
  if (process.argv.includes('--interface')) delete allowed.rust;
  else {
    const run = Bun.spawnSync(['cargo', ...TREE, '--manifest-path', 'src-tauri/Cargo.toml'], { cwd: root });
    if (!run.success) throw new Error(run.stderr.toString());
    Object.assign(now, ofRust(run.stdout.toString()));
  }
  const bad = over(now, allowed);
  if (bad.length) {
    for (const k of bad) console.log(`${k}: ${now[k]} packages, ${allowed[k] ?? 0} allowed`);
    console.log(
      '\nDo it in a few lines of your own, or with a package that is here already. These numbers never go up.',
    );
    process.exit(1);
  }
  const better = under(now, allowed);
  if (better.length && process.argv.includes('--lower')) {
    const all = (await file.json()) as Counts;
    await Bun.write(file, `${JSON.stringify(lowered({ ...all, ...now }, all), null, 2)}\n`);
  } else if (better.length) {
    console.log(
      `Fewer than quality/packages.json allows. Keep it that way: bun scripts/packages.ts --lower\n${better.join('\n')}`,
    );
    process.exit(1);
  }
}
