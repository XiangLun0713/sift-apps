/**
 * Which checks a change needs. `quality/ran.json` says which screen tests ran which function, written by
 * `bun run record`. Where it does not know, it picks more tests and never fewer.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { functions } from './functions';

export const RAN = 'quality/ran.json';
/** For each spec what it said when it was recorded and how many seconds it took, and for each file its functions, as `key=0,4 key=*`. */
export type Ran = { specs: Record<string, [said: string, seconds: number]>; files: Record<string, string> };
export type Change = { path: string; before: string | null; now: string | null };
export type Pick = { rust: boolean; web: boolean; specs: string[] };

const root = join(import.meta.dir, '..');
const CODE = /^(?:src|terminal)\/.*\.tsx?$/;
/** Nothing here reaches a screen, or the unit tests look at it. The workflow of the checks proves itself by running. */
const APART =
  /^(?:src-tauri|docs(?!\/notes)|design|extension|marketplace|\.github(?!\/workflows\/check\.yml)|\.githooks|quality)\/|^scripts\/(?!ui\.ts|design\.ts)|\.test\.ts$|\.md$|^(?:LICENSE|install\.sh|icon\.svg|rust-toolchain\.toml|\.gitignore)$|\.d\.ts$/;
const RUST = /^src-tauri\/|^rust-toolchain\.toml$|^scripts\/check\.ts$|^\.github\/workflows\/check\.yml$/;
/** Files outside of src-tauri that the Rust tests read. */
const RUST_READS = /^src\/.*cases\.json$|^marketplace\//;
export const said = (text: string) => Bun.hash(text).toString(36).slice(0, 7);

/** The functions of a file with the specs that ran each. `*` stands for nearly all. */
export function parse(line: string, specs: string[]): Map<string, string[]> {
  const found = line.split(' ').filter(Boolean);
  return new Map(
    found.map((one) => {
      const [key, who] = one.split('=') as [string, string];
      return [key, who === '*' ? specs : who.split(',').flatMap((i) => (i ? [specs[Number(i)]!] : []))];
    }),
  );
}

/** Which files load this one, by the paths they name. */
export function loaders(all: Record<string, string>): Map<string, string[]> {
  const from = new Map<string, string[]>();
  for (const [path, text] of Object.entries(all))
    for (const [, name] of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const to = join(dirname(path), name!);
      const real = [to, `${to}.ts`, `${to}.tsx`, `${to}/index.ts`, `${to}/index.tsx`].find((p) => p in all);
      const at = real ?? to;
      from.set(at, [...(from.get(at) ?? []), path]);
    }
  return from;
}

/** `all` holds the code of the interface and the text of every spec, as they are now. */
export function pick(changes: Change[], ran: Ran, all: Record<string, string>): Pick {
  const specs = Object.keys(all).filter((p) => /^e2e\/[^/]+\.spec\.ts$/.test(p) && !p.endsWith('speed.spec.ts'));
  const known = Object.keys(ran.specs);
  const rust = changes.some(({ path }) => RUST.test(path) || RUST_READS.test(path));
  const web = changes.filter(({ path }) => !APART.test(path));
  if (!web.length) return { rust, web: false, specs: [] };

  const from = loaders(all);
  const chosen = new Set<string>();
  const add = (more: Iterable<string>) => {
    for (const s of more) chosen.add(s);
  };
  const whole = (path: string, seen = new Set<string>()): void => {
    if (seen.has(path)) return;
    seen.add(path);
    if (specs.includes(path)) return add([path]);
    // Without functions of its own, or new since the recording, whoever loads it can show it.
    const line = ran.files[path];
    if (line) return add([...parse(line, known).values()].flat());
    // What nobody loads is where the app starts, or something that the tests stand on.
    const by = from.get(path) ?? [];
    if (!by.length) add(specs);
    for (const p of by) whole(p, seen);
  };

  for (const { path, before, now } of web) {
    if (/^e2e\/[^/]+\.spec\.ts$/.test(path)) add([path]);
    // Nearly every change adds one, and all that other screens show of it is a dot. The pictures stand on the same page.
    else if (/^src\/news\/.*\.json$|^docs\/notes\//.test(path)) add(specs.filter((s) => s === 'e2e/news.spec.ts'));
    else if (/^(?:src\/[^/]+|terminal)\/.*\.(?:css|json|html)$/.test(path)) {
      // A list is read by the feature whose folder it is in.
      const folder = path.startsWith('terminal/') ? 'terminal' : path.split('/', 2).join('/');
      const beside = Object.keys(ran.files).filter((p) => p.startsWith(`${folder}/`));
      for (const p of from.get(path) ?? (beside.length ? beside : [''])) whole(p);
    } else if (!CODE.test(path)) add(specs);
    else if (before === null) whole(path);
    else {
      const old = functions(path, before);
      const next = now === null ? { fns: [], rest: '' } : functions(path, now);
      const kept = new Set(next.fns.map((f) => f.key));
      const gone = old.fns.filter((f) => !kept.has(f.key));
      const who = parse(ran.files[path] ?? '', known);
      if (gone.some((f) => !who.has(f.key))) whole(path);
      for (const { key } of gone) add(who.get(key) ?? []);
      if (old.rest !== next.rest || !gone.length) {
        whole(path);
        for (const p of from.get(path) ?? []) whole(p);
      }
    }
  }
  // One that changed since the recording, or was never in it, may run more than is known. So it always runs.
  add(specs.filter((s) => ran.specs[s]?.[0] !== said(all[s]!)));
  return { rust, web: true, specs: specs.filter((s) => chosen.has(s)).sort() };
}

/** Those you changed always run. Then come those that ran most of the files you changed, for as long as there is time. */
export function soon(
  specs: string[],
  ran: Ran,
  changed: string[],
  seconds: number,
): { now: string[]; later: string[] } {
  let left = seconds;
  const takes = (s: string) => ran.specs[s]?.[1] ?? 5;
  const known = Object.keys(ran.specs);
  const near = new Map<string, number>();
  for (const path of changed)
    for (const who of parse(ran.files[path] ?? '', known).values())
      // What nearly every test runs says nothing about which is close.
      if (who.length < known.length) for (const s of who) near.set(s, (near.get(s) ?? 0) + 1);
  const rank = (s: string) => (changed.includes(s) ? Infinity : (near.get(s) ?? 0));
  const now: string[] = [];
  for (const s of specs.toSorted((x, y) => (rank(x) === rank(y) ? takes(x) - takes(y) : rank(y) - rank(x)))) {
    if (takes(s) > left && now.length && !changed.includes(s)) continue;
    left -= takes(s);
    now.push(s);
  }
  return { now: now.toSorted(), later: specs.filter((s) => !now.includes(s)) };
}

const git = (...args: string[]) => Bun.spawnSync(['git', ...args], { cwd: root });
const out = (...args: string[]) => git(...args).stdout.toString();

/** Everything since the branch left `base`, also what is not committed. Null when there is nothing to compare with. */
export function since(base: string): Change[] | null {
  const from = out('merge-base', base, 'HEAD').trim();
  if (!from) return null;
  const names = [
    ...out('diff', '--name-only', '--no-renames', '-z', from).split('\0'),
    ...out('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
  ].filter(Boolean);
  return names.map((path) => {
    const old = git('show', `${from}:${path}`);
    const at = join(root, path);
    return {
      path,
      before: old.success ? old.stdout.toString() : null,
      now: existsSync(at) ? readFileSync(at, 'utf8') : null,
    };
  });
}

export function here(): { ran: Ran; all: Record<string, string> } {
  const paths = [...new Bun.Glob('{src,terminal,e2e}/**/*.{ts,tsx}').scanSync(root)];
  const text = (p: string) => readFileSync(join(root, p), 'utf8');
  return {
    ran: existsSync(join(root, RAN)) ? (JSON.parse(text(RAN)) as Ran) : { specs: {}, files: {} },
    all: Object.fromEntries(paths.filter((p) => !/\.(?:test|d)\.ts$/.test(p)).map((p) => [p, text(p)])),
  };
}

/** Enough machines that each has less than a minute of tests, and never so many that other pull requests wait for one. */
export const shares = (specs: string[], ran: Ran) => {
  const seconds = specs.reduce((sum, s) => sum + (ran.specs[s]?.[1] ?? 5), 0);
  const n = Math.min(8, Math.ceil(seconds / 160));
  return Array.from({ length: n }, (_, i) => `${i + 1}/${n}`);
};

/** For GitHub: writes down which machines a pull request into `base` needs. Without a base, everything runs. */
if (import.meta.main) {
  const changes = process.argv[2] ? since(process.argv[2]) : null;
  const { ran, all } = here();
  const every = { path: 'package.json', before: null, now: null };
  const { rust, web, specs } = pick(changes ?? [every], ran, all);
  const lines = [
    `rust=${rust || !changes}`,
    `web=${web}`,
    `specs=${specs.join(' ')}`,
    `shares=${JSON.stringify(shares(specs, ran))}`,
  ];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) await Bun.write(Bun.file(process.env.GITHUB_OUTPUT), `${lines.join('\n')}\n`);
}
