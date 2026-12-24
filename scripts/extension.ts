// Puts the Chrome extension together in dist-extension/, ready to load or to zip for a release.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
};

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const out = join(root, 'dist-extension');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  cpSync(join(root, 'extension'), out, { recursive: true });
  for (const [size, file] of Object.entries(ICONS))
    cpSync(join(root, `src-tauri/icons/${size}x${size}.png`), join(out, file));
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Load this folder in chrome://extensions: ${out}`);
}
