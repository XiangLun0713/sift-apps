/** The interface, with Bun alone. `dev` serves it while you work, `build` fills dist/, `show <port>` serves dist/ to the tests, and `slots <port>` serves Sift with a made-up feature in every slot. */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { BunPlugin } from 'bun';

const root = join(import.meta.dir, '..');
const dist = join(root, 'dist');

/** Each save reaches the window without a reload. A port that is taken is an error, because Tauri looks at this one. */
async function dev() {
  const page = (await import('../index.html')).default;
  const { url } = Bun.serve({
    hostname: 'localhost',
    port: 5199,
    development: { hmr: true, console: true },
    routes: { '/': page },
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

export async function build(outdir = dist, plugins: BunPlugin[] = []) {
  rmSync(outdir, { recursive: true, force: true });
  const { outputs } = await Bun.build({
    entrypoints: [join(root, 'index.html')],
    outdir,
    plugins,
    minify: true,
    publicPath: '/',
    cssTarget: 'safari26',
  });
  return [...outputs, ...(await buildPhone(join(outdir, 'phone'))), ...(await buildTerminal(join(outdir, 'terminal')))];
}

/** The terminal is a page of its own, so Sift does not carry it along. The Rust side serves these three files by name. */
async function buildTerminal(outdir: string) {
  const { outputs } = await Bun.build({
    entrypoints: [join(root, 'terminal/index.html')],
    outdir,
    naming: { entry: '[name].[ext]', chunk: '[name].[ext]', asset: '[name].[ext]' },
    minify: true,
    publicPath: './',
    cssTarget: 'safari26',
  });
  return outputs;
}

/** The page a phone gets from the Mac. The Rust side serves these five files by name, so the names are fixed. */
async function buildPhone(outdir: string) {
  const from = join(root, 'phone');
  const { outputs } = await Bun.build({
    entrypoints: [join(from, 'index.html'), join(from, 'sw.ts')],
    outdir,
    naming: { entry: '[name].[ext]', chunk: '[name].[ext]', asset: '[name].[ext]' },
    minify: true,
    publicPath: './',
    cssTarget: 'safari17',
  });
  await Bun.write(join(outdir, 'icon.png'), Bun.file(join(root, 'src-tauri/icons/128x128@2x.png')));
  // Added here, or the build would give the icon a name of its own.
  const page = Bun.file(join(outdir, 'index.html'));
  const icon = '<link rel="icon" href="icon.png"><link rel="apple-touch-icon" href="icon.png">';
  await Bun.write(page, (await page.text()).replace('</head>', `${icon}</head>`));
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
  else if (what === 'build')
    for (const { path, size } of await build())
      console.log(`${path.slice(dist.length + 1)}  ${Math.ceil(size / 1024)} KB`);
  else if (what === 'show') show(Number(port));
  else if (what === 'slots') {
    const made = join(root, 'node_modules/.cache/slots');
    await build(made, [slots]);
    show(Number(port), made);
  } else throw new Error('Say dev, build, show <port> or slots <port>');
}
