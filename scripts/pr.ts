/** What a pull request must bring, compared with the branch it goes into. CI runs it with its words in PR_TITLE and PR_BODY. */
import { dropped, KEPT, type Kept } from './kept';
import { type Counts, over } from './lint';
import { type Limits, looser } from './speed';
import { COUNTS } from './tokens';

const CODE = /^(src|src-tauri\/src)\/.*\.(tsx?|rs|css)$/;
const TITLE = /^(feat|fix|docs|test|chore): \S/;
const NEWS = /^src\/news\/.+\.json$/;
const TEST = /\.(test|spec)\.ts$/;

/** What a file in quality/ allows here and on the other branch. Before is null when the file is new. */
type Allowed = { path: string; now: Counts; before: Counts | null };

export function lacks(title: string, changed: string[], added: string, body: string, allowed: Allowed[]): string[] {
  const code = changed.filter((p) => CODE.test(p) && !TEST.test(p));
  const tested = changed.some((p) => TEST.test(p)) || /^\+\s*#\[test\]/m.test(added);
  const excused = /^No test: \S.{9,}/m.test(body);
  const noticed = /^(feat|fix):/.test(title) && code.length > 0;
  const told = changed.some((p) => NEWS.test(p)) || /^No news: \S.{9,}/m.test(body);
  return [
    ...(TITLE.test(title)
      ? []
      : [`The title has to start with feat:, fix:, docs:, test: or chore:, and it is “${title}”`]),
    ...(noticed && !told
      ? ['Say in src/news/next/ what the user notices, or write “No news: <reason>” in the pull request.']
      : []),
    ...(code.length && !tested && !excused
      ? [`No test comes with ${code.join(', ')}. Add one, or write “No test: <reason>” in the pull request.`]
      : []),
    ...allowed.flatMap(({ path, now, before }) =>
      before ? over(now, before).map((k) => `${path} allows more for ${k}. It may only go down.`) : [],
    ),
  ];
}

if (import.meta.main) {
  const base = process.argv[2] ?? 'origin/main';
  const git = (...args: string[]) => Bun.spawnSync(['git', ...args]).stdout.toString();
  if (!git('rev-parse', '--verify', `${base}^{commit}`)) throw new Error(`There is no ${base} to compare with`);
  const counts = async (path: string): Promise<Allowed> => {
    const before = git('show', `${base}:${path}`);
    return {
      path,
      now: (await Bun.file(path).json()) as Counts,
      before: before ? (JSON.parse(before) as Counts) : null,
    };
  };
  const wrong = lacks(
    process.env.PR_TITLE ?? '',
    git('diff', '--name-only', `${base}...HEAD`).trim().split('\n'),
    git('diff', `${base}...HEAD`, '--', 'src-tauri/src'),
    process.env.PR_BODY ?? '',
    await Promise.all(['quality/lint.json', COUNTS].map(counts)),
  );
  const speed = git('show', `${base}:quality/speed.json`);
  if (speed)
    wrong.push(...looser((await Bun.file('quality/speed.json').json()) as Limits, JSON.parse(speed) as Limits));
  const good = git('show', `${base}:${KEPT}`);
  if (good)
    wrong.push(
      ...dropped((await Bun.file(KEPT).json()) as Kept[], JSON.parse(good) as Kept[], process.env.PR_BODY ?? ''),
    );
  if (wrong.length) {
    console.log(wrong.join('\n'));
    process.exit(1);
  }
}
