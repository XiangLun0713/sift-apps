/** What a pull request must bring, compared with the branch it goes into. CI runs it with the text in PR_BODY. */
import { type Counts, over } from './lint';
import { type Limits, looser } from './speed';

const CODE = /^(src|src-tauri\/src)\/.*\.(tsx?|rs|css)$/;
const TEST = /\.(test|spec)\.ts$/;

export function lacks(changed: string[], added: string, body: string, now: Counts, before: Counts): string[] {
  const code = changed.filter((p) => CODE.test(p) && !TEST.test(p));
  const tested = changed.some((p) => TEST.test(p)) || /^\+\s*#\[test\]/m.test(added);
  const excused = /^No test: \S.{9,}/m.test(body);
  return [
    ...(code.length && !tested && !excused
      ? [`No test comes with ${code.join(', ')}. Add one, or write “No test: <reason>” in the pull request.`]
      : []),
    ...over(now, before).map((k) => `quality/lint.json allows more for ${k}. It may only go down.`),
  ];
}

if (import.meta.main) {
  const base = process.argv[2] ?? 'origin/main';
  const git = (...args: string[]) => Bun.spawnSync(['git', ...args]).stdout.toString();
  const before = git('show', `${base}:quality/lint.json`);
  const wrong = lacks(
    git('diff', '--name-only', `${base}...HEAD`).trim().split('\n'),
    git('diff', `${base}...HEAD`, '--', 'src-tauri/src'),
    process.env.PR_BODY ?? '',
    (await Bun.file('quality/lint.json').json()) as Counts,
    before ? (JSON.parse(before) as Counts) : {},
  );
  const speed = git('show', `${base}:quality/speed.json`);
  if (speed)
    wrong.push(...looser((await Bun.file('quality/speed.json').json()) as Limits, JSON.parse(speed) as Limits));
  if (wrong.length) {
    console.log(wrong.join('\n'));
    process.exit(1);
  }
}
