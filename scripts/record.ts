/** `bun run record`: runs every screen test with a marked build, and writes down which ones ran which function. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { functions } from './functions';
import { here, RAN, type Ran, said } from './pick';

/** One try of one test. It ran nothing for certain when it failed halfway. */
export type Line = [spec: string, title: string, ms: number, ran: string[] | null];

/** More of the specs than this is as good as all, and one star keeps the file small. */
const NEARLY_ALL = 0.8;

/** A spec with a test that never passed is left out, and then it runs with every change. */
export function table(tries: Line[], all: Record<string, string>): Ran {
  const passed = new Set(tries.filter(([, , , ran]) => ran).map(([spec, title]) => `${spec} ${title}`));
  const bad = new Set(tries.filter(([spec, title]) => !passed.has(`${spec} ${title}`)).map(([spec]) => spec));
  const lines = tries.flatMap(([spec, , ms, ran]) => (ran && !bad.has(spec) ? [{ spec, ms, ran }] : []));
  const specs = [...new Set(lines.map(({ spec }) => `e2e/${spec}`))].sort();
  const who = new Map<string, Set<number>>();
  const seconds = specs.map(() => 0);
  for (const { spec, ms, ran } of lines) {
    const i = specs.indexOf(`e2e/${spec}`);
    seconds[i]! += ms / 1000;
    for (const name of ran) who.set(name, (who.get(name) ?? new Set()).add(i));
  }
  const files = Object.entries(all)
    .filter(([path]) => /^(?:src|terminal)\//.test(path))
    .map(([path, text]) => {
      const keys = [...new Set(functions(path, text).fns.map((f) => f.key))];
      const each = keys.map((key) => {
        const by = [...(who.get(`${path} ${key}`) ?? [])].sort((a, b) => a - b);
        return `${key}=${by.length > specs.length * NEARLY_ALL ? '*' : by.join()}`;
      });
      return [path, each.join(' ')] as const;
    });
  return {
    specs: Object.fromEntries(specs.map((s, i) => [s, [said(all[s]!), Math.max(1, Math.round(seconds[i]!))]])),
    files: Object.fromEntries(files.sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const folder = mkdtempSync(join(tmpdir(), 'sift-record-'));
  const file = join(folder, 'ran.jsonl');
  const env = { ...process.env, SIFT_RECORD: file };
  const run = (...step: string[]) =>
    Bun.spawnSync(step, { cwd: root, env, stdout: 'inherit', stderr: 'inherit' }).success;
  if (!run('bun', 'scripts/ui.ts', 'marked')) throw new Error('The interface could not be built');
  run('bunx', 'playwright', 'test', '--retries', '1');
  const lines = readFileSync(file, 'utf8').trim().split('\n');
  rmSync(folder, { recursive: true });
  run('bun', 'scripts/ui.ts', 'build');
  const { all } = here();
  const ran = table(
    lines.map((l) => JSON.parse(l) as Line),
    all,
  );
  await Bun.write(join(root, RAN), `${JSON.stringify(ran, null, 1)}\n`);
  const out = Object.keys(all).filter((p) => p.endsWith('.spec.ts') && !p.endsWith('speed.spec.ts') && !ran.specs[p]);
  console.log(`Written down for ${Object.keys(ran.specs).length} files. These always run: ${out.join(', ')}`);
}
