/** Builds what a release holds, in release/: the app for both kinds of Mac, its signature, latest.json, checksums and the extension. */

import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';
import { withGh } from './gh';

const REPO = 'XiangLun0713/sift-apps';

/** What running copies of Sift read to find an update. Both kinds of Mac get the same file. */
export function latest(version: string, signature: string, date: string) {
  const url = `https://github.com/${REPO}/releases/download/v${version}/Sift.app.tar.gz`;
  const one = { signature: signature.trim(), url };
  return { version, pub_date: date, platforms: { 'darwin-aarch64': one, 'darwin-x86_64': one } };
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  $.cwd(root);
  const { version } = (await Bun.file(join(root, 'package.json')).json()) as { version: string };
  const cargo = /^version = "(.+)"/m.exec(await Bun.file(join(root, 'src-tauri/Cargo.toml')).text())?.[1];
  const tag = process.env.GITHUB_REF_NAME;
  if (cargo !== version) throw new Error(`package.json says ${version} and Cargo.toml says ${cargo}`);
  if (tag && tag !== `v${version}`) throw new Error(`The tag is ${tag}, but the version is ${version}`);
  if (!process.env.TAURI_SIGNING_PRIVATE_KEY)
    throw new Error('TAURI_SIGNING_PRIVATE_KEY is missing, so nobody could update to this build');

  const bundle = { createUpdaterArtifacts: true, ...(await withGh(['arm64', 'amd64'])) };
  await $`bunx tauri build --bundles app --target universal-apple-darwin --config ${JSON.stringify({ bundle })}`;
  const built = join(root, 'src-tauri/target/universal-apple-darwin/release/bundle/macos');
  await $`codesign --verify --deep --strict ${built}/Sift.app`;

  const out = join(root, 'release');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  await $`cp ${built}/Sift.app.tar.gz ${built}/Sift.app.tar.gz.sig ${out}/`;
  const signature = await Bun.file(join(out, 'Sift.app.tar.gz.sig')).text();
  await Bun.write(
    join(out, 'latest.json'),
    JSON.stringify(latest(version, signature, new Date().toISOString()), null, 2),
  );
  await $`bun scripts/extension.ts`;
  await $`cd dist-extension && zip -qr ${out}/open-in-sift-extension.zip .`;
  await $`cd ${out} && shasum -a 256 Sift.app.tar.gz open-in-sift-extension.zip > SHA256SUMS`;
}
