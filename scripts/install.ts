/** Moves the built app to ~/Applications, so cleaning the project never removes the app you use. */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';

const ID = 'dev.sift.desktop';
const built = join(import.meta.dir, '../src-tauri/target/release/bundle/macos/Sift.app');
const folder = join(homedir(), 'Applications');
const app = join(folder, 'Sift.app');
const next = join(folder, '.Sift-next.app');
const register =
  '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

const idOf = async (path: string) =>
  (
    await $`/usr/bin/plutil -extract CFBundleIdentifier raw ${join(path, 'Contents/Info.plist')}`
      .nothrow()
      .quiet()
      .text()
  ).trim();
if ((await idOf(built)) !== ID) throw new Error('Build the app first: bun run app');
if (existsSync(app) && (await idOf(app)) !== ID) throw new Error(`${app} is a different app, so it was left alone`);
await $`/usr/bin/codesign --verify --deep --strict ${built}`.quiet();

mkdirSync(folder, { recursive: true });
rmSync(next, { recursive: true, force: true });
await $`/usr/bin/ditto ${built} ${next}`;
rmSync(app, { recursive: true, force: true });
renameSync(next, app);
// Two copies would compete for sift:// links.
await $`${register} -u ${built}`.nothrow().quiet();
rmSync(built, { recursive: true, force: true });
await $`${register} -f ${app}`.quiet();

const login = join(homedir(), 'Library/LaunchAgents/Sift.plist');
if (existsSync(login)) {
  const text = readFileSync(login, 'utf8');
  writeFileSync(
    login,
    text.replace(
      /<string>[^<]*\/Sift\.app\/Contents\/MacOS\/sift<\/string>/,
      () => `<string>${app}/Contents/MacOS/sift</string>`,
    ),
  );
}
console.log(`Installed ${app}. Quit and reopen Sift to use it.`);
