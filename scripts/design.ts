/**
 * The design book: Sift's own parts, each in every state, on a page of its own. `bun run design` serves it while you
 * work, and `bun run design build` puts it in dist-design/, which opens without a server. Sift carries it in design/.
 */
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Source } from './rules';

/** A part that this many files use is shared, so it needs a story. */
const SHARED = 3;
/** Shared parts that cannot stand alone, as `src/File.tsx Name`, and why. Nothing else may go without a story. */
export const LEFT_OUT: Record<string, string> = {
  'src/diff/FileName.tsx FileName': 'the head of a file in the code, which has a story',
  'src/pet/Cells.tsx Cells': 'the coloured cells inside a drawn pet, which has a story',
  'src/pet/Part.tsx Part': 'the empty box around one part of a pet, which has a story',
};

/** The parts a file draws: names it imports from a .tsx file and writes as `<Name`. */
function drawn({ path, text }: Source, files: Set<string>): string[] {
  return [...text.matchAll(/^import\s+(?!type\b)[^;]*?\{([^}]*)\}\s*from\s*'(\.[^']*)'/gm)].flatMap(
    ([, names, from]) => {
      const at = join(dirname(path), from!);
      const file = [`${at}.tsx`, `${at}/index.tsx`].find((f) => files.has(f));
      if (!file) return [];
      return names!
        .split(',')
        .map((n) => n.trim().split(/\s+as\s+/))
        .filter(([name, here = name]) => /^[A-Z]\w*$/.test(name!) && new RegExp(`<${here}(?![\\w.])`).test(text))
        .map(([name]) => `${file} ${name}`);
    },
  );
}

/** What is shared and has no story, and what is left out without need. */
export function untold(files: Source[], leftOut = LEFT_OUT): string[] {
  const paths = new Set(files.map((f) => f.path));
  const uses = new Map<string, number>();
  for (const f of files)
    if (/^src\/.*(?<!\.test)\.tsx$/.test(f.path))
      for (const part of new Set(drawn(f, paths))) uses.set(part, (uses.get(part) ?? 0) + 1);
  const shared = [...uses].filter(([part, n]) => n >= SHARED && !/Context$/.test(part)).map(([part]) => part);
  const told = new Set(files.filter((f) => f.path.startsWith('design/')).flatMap((f) => drawn(f, paths)));
  return [
    ...shared
      .filter((p) => !told.has(p) && !leftOut[p])
      .map(
        (p) =>
          `${p} is used in ${uses.get(p)} files, but has no story in design/stories/. DESIGN.md says how to add one`,
      ),
    ...Object.keys(leftOut)
      .filter((p) => told.has(p) || !shared.includes(p))
      .map((p) => `${p} needs no place in LEFT_OUT of scripts/design.ts`),
  ];
}

const root = join(import.meta.dir, '..');
const PAGES = ['design/index.html', 'design/frame.html'].map((p) => join(root, p));

/** Each page holds its own styles and code, because a browser loads no other file for a page that has no server. */
export async function build(outdir = join(root, 'dist-design')) {
  rmSync(outdir, { recursive: true, force: true });
  const { outputs } = await Bun.build({ entrypoints: PAGES, outdir, target: 'browser', compile: true, minify: true });
  return outputs;
}

/** The same for inside Sift, whose page rules allow no code within a page. The fonts are the files Sift has already. */
export async function buildInside(dist: string) {
  const { outputs } = await Bun.build({
    entrypoints: PAGES,
    outdir: join(dist, 'design'),
    naming: { asset: '../[name]-[hash].[ext]' },
    splitting: true,
    minify: true,
    publicPath: './',
    cssTarget: 'safari26',
  });
  return outputs;
}

async function dev() {
  const [book, frame] = await Promise.all([import('../design/index.html'), import('../design/frame.html')]);
  const { url } = Bun.serve({
    hostname: 'localhost',
    port: 5198,
    development: { hmr: true, console: true },
    routes: { '/': book.default, '/frame.html': frame.default },
  });
  console.log(`The design book is at ${url}`);
  if (process.platform === 'darwin') Bun.spawn(['open', url.href]);
}

if (import.meta.main) {
  const [what = 'dev', port] = process.argv.slice(2);
  if (what === 'dev') await dev();
  else if (what === 'build') {
    await build();
    console.log('Open dist-design/index.html');
  } else if (what === 'show') {
    const made = join(root, 'node_modules/.cache/design');
    await build(made);
    (await import('./ui')).show(Number(port), made);
  } else throw new Error('Say dev, build or show <port>');
}
