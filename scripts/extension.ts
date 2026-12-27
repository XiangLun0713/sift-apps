// Puts the Chrome extension together in dist-extension/, ready to load or to zip for a release.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error Plain JavaScript, because Chrome loads it as it is.
import { SITES } from '../extension/sites.js';

const ICONS = { 32: '32.png', 128: '128.png' };

export const manifest = {
  manifest_version: 3,
  name: 'Open in Sift',
  version: '1.0.0',
  description: 'Click the icon on a pull request to open it in Sift.',
  icons: ICONS,
  action: { default_title: 'Open in Sift', default_icon: ICONS },
  background: { service_worker: 'worker.js', type: 'module' },
  // Only the page you click on, and only at that moment.
  permissions: ['activeTab', 'scripting', 'declarativeContent'],
  // Not given until you turn a site on in Options, or send your tabs from there.
  optional_host_permissions: (SITES as { matches: string[] }[]).flatMap((s) => s.matches),
  options_page: 'options.html',
};

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const out = join(root, 'dist-extension');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  cpSync(join(root, 'extension'), out, { recursive: true });
  // Chrome runs a script inside a page as one plain file, so this one is put together with what it imports.
  await Bun.build({ entrypoints: [join(root, 'extension/click.js')], outdir: out, format: 'iife' });
  rmSync(join(out, 'decide.js'));
  for (const [size, file] of Object.entries(ICONS))
    cpSync(join(root, `src-tauri/icons/${size}x${size}.png`), join(out, file));
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Load this folder in chrome://extensions: ${out}`);
}
