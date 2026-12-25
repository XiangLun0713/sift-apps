/**
 * Lints everything. What was there when the rules came is counted in quality/lint.json, by file and rule.
 * A count may only go down: `bun run lint --lower` writes the lower ones, and nothing raises them.
 */
import { join, relative } from 'node:path';

export type Counts = Record<string, number>;
export type Finding = { path: string; rule: string; message: string; line: number };
type Report = { filePath: string; messages: { ruleId: string | null; message: string; line?: number }[] }[];

/** `bun lint` finds the same as ESLint would, and reports it the same way. */
export const findings = (report: Report, root: string): Finding[] =>
  report.flatMap(({ filePath, messages }) =>
    messages.map((m) => ({
      path: relative(root, filePath).replaceAll('\\', '/'),
      rule: m.ruleId ?? 'no-rule',
      message: m.message.split('\n')[0]!,
      line: m.line ?? 0,
    })),
  );

export function count(all: Finding[]): Counts {
  const out: Counts = {};
  for (const d of all) {
    const key = `${d.path} ${d.rule}`;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}
/** Files and rules with more findings than allowed. */
export const over = (now: Counts, allowed: Counts) => Object.keys(now).filter((k) => now[k]! > (allowed[k] ?? 0));
export const under = (now: Counts, allowed: Counts) => Object.keys(allowed).filter((k) => (now[k] ?? 0) < allowed[k]!);
/** The lower of both, so writing it can never allow more. */
export const lowered = (now: Counts, allowed: Counts): Counts =>
  Object.fromEntries(
    Object.entries(allowed)
      .map(([k, n]) => [k, Math.min(n, now[k] ?? 0)] as const)
      .filter(([, n]) => n > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const file = Bun.file(join(root, 'quality/lint.json'));
  // `--no-script`, because this file is the project's own lint script.
  const run = Bun.spawnSync(['bun', 'lint', '--no-script', '--format=json', '.'], { cwd: root });
  // 1 only says that there are findings. Anything else is a broken setup, which must never look clean.
  if (run.exitCode !== 0 && run.exitCode !== 1) throw new Error(run.stderr.toString());
  const found = findings(JSON.parse(run.stdout.toString()) as Report, root);
  const [now, allowed] = [count(found), (await file.json()) as Counts];
  const bad = over(now, allowed);
  for (const key of bad) {
    console.log(`${key}: ${now[key]} found, ${allowed[key] ?? 0} allowed`);
    for (const d of found.filter((x) => `${x.path} ${x.rule}` === key)) console.log(`  line ${d.line}: ${d.message}`);
  }
  if (bad.length) {
    console.log('\nFix these. `bun run fix` does the simple ones. The allowed numbers never go up.');
    process.exit(1);
  }
  const better = under(now, allowed);
  if (better.length && process.argv.includes('--lower'))
    await Bun.write(file, `${JSON.stringify(lowered(now, allowed), null, 2)}\n`);
  else if (better.length) {
    console.log(`Better than quality/lint.json allows. Keep it that way: bun run lint --lower\n${better.join('\n')}`);
    process.exit(1);
  }
}
