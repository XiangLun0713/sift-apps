/** The interface, with Bun alone. `dev` serves it while you work, `build` fills dist/, `marked` fills it for `bun run record`, `show <port>` serves dist/ to the tests, and `slots <port>` serves Sift with a made-up feature in every slot. */
import { cpSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { BunPlugin } from 'bun';
import { buildInside } from './design';

const root = join(import.meta.dir, '..');
const dist = join(root, 'dist');
/** The pictures of the release notes. They are read from Sift itself, because the interface never uses the network. */
const PICTURES = join(root, 'docs/told');

/** The type checker of the plugin page. Large, so it is a file of its own that nothing loads until that page is open. */
const TYPED = 'typed.js';
async function buildTyped(outdir?: string) {
  const { outputs } = await Bun.build({
    entrypoints: [join(root, 'src/typed/worker.ts')],
    ...(outdir ? { outdir } : {}),
    naming: TYPED,
    minify: true,
  });
  return outputs;
}

/** Each save reaches the window without a reload. A port that is taken is an error, because Tauri looks at this one. */
async function dev() {
  const page = (await import('../index.html')).default;
  const [book, frame] = await Promise.all([import('../design/index.html'), import('../design/frame.html')]);
  const { url } = Bun.serve({
    hostname: 'localhost',
    port: 5199,
    development: { hmr: true, console: true },
    routes: {
      '/': page,
      '/design/index.html': book.default,
      '/design/frame.html': frame.default,
      '/told/:name': (req) => new Response(Bun.file(join(PICTURES, basename(req.params.name)))),
      [`/${TYPED}`]: async () => new Response((await buildTyped())[0]),
    },
  });
  console.log(`The interface is at ${url}`);
}

/** Puts the feature of `e2e/slots.spec.ts` in place of Sift's own list. Its build is kept out of dist/, so it can never be shipped. */
const slots: BunPlugin = {
  name: 'slots',
  setup: (b) => {
    b.onResolve({ filter: /^\.\.\/features$/ }, () => ({ path: join(root, 'e2e/slots/features.ts') }));
  },
};

/** Another name as soon as anything in the code of Sift is other. */
async function sourceOf() {
  const names = [...new Bun.Glob('src/**/*.{ts,tsx,json}').scanSync(root)].sort();
  const texts = await Promise.all(['bun.lock', ...names].map((name) => Bun.file(join(root, name)).text()));
  return Bun.hash(texts.join('\0')).toString(36);
}

export async function build(outdir = dist, plugins: BunPlugin[] = []) {
  rmSync(outdir, { recursive: true, force: true });
  const { outputs } = await Bun.build({
    entrypoints: [join(root, 'index.html')],
    outdir,
    plugins,
    // What is loaded only when it is asked for, such as the release notes, is a file of its own.
    splitting: true,
    minify: true,
    publicPath: '/',
    // What one build worked out is never used by another.
    define: { SIFT_BUILD: JSON.stringify(await sourceOf()) },
    cssTarget: 'safari26',
  });
  cpSync(PICTURES, join(outdir, 'told'), { recursive: true });
  return [
    ...outputs,
    ...(await buildInside(outdir)),
    ...(await buildTyped(outdir)),
    ...(await buildTerminal(join(outdir, 'terminal'), plugins)),
  ];
}

/** The terminal is a page of its own, so Sift does not carry it along. The Rust side serves these three files by name. */
async function buildTerminal(outdir: string, plugins: BunPlugin[]) {
  const { outputs } = await Bun.build({
    entrypoints: [join(root, 'terminal/index.html')],
    outdir,
    naming: { entry: '[name].[ext]', chunk: '[name].[ext]', asset: '[name].[ext]' },
    minify: true,
    publicPath: './',
    plugins,
    cssTarget: 'safari26',
  });
  return outputs;
}

/** Only files the build made can be asked for, so no path in a request reaches the disk. */
export function show(port: number, from = dist) {
  const files = new Map([...new Bun.Glob('**/*').scanSync(from)].map((path) => [`/${path}`, join(from, path)]));
  return Bun.serve({
    hostname: 'localhost',
    port,
    fetch(req) {
      const { pathname } = new URL(req.url);
      const path = files.get(pathname.endsWith('/') ? `${pathname}index.html` : pathname);
      return path ? new Response(Bun.file(path)) : new Response(null, { status: 404 });
    },
  });
}

if (import.meta.main) {
  const [what, port] = process.argv.slice(2);
  if (what === 'dev') await dev();
  else if (what === 'build' || what === 'marked')
    // Marked for `bun run record`, so each function says when it runs. Loaded only then, because it takes a while.
    for (const { path, size } of await build(dist, what === 'marked' ? [(await import('./functions')).marks] : []))
      console.log(`${path.slice(dist.length + 1)}  ${Math.ceil(size / 1024)} KB`);
  else if (what === 'show') show(Number(port));
  else if (what === 'slots') {
    const made = join(root, 'node_modules/.cache/slots');
    // The recording asks for marks here too.
    await build(made, process.env.SIFT_RECORD ? [slots, (await import('./functions')).marks] : [slots]);
    show(Number(port), made);
  } else throw new Error('Say dev, build, marked, show <port> or slots <port>');
}
