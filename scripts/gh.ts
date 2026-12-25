/** GitHub's own `gh`, put inside the app, so that nobody has to install it. It is downloaded once and must match the sums below. */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';

/** From `gh_<version>_checksums.txt` in GitHub's release. Raise all three together. */
export const VERSION = '2.108.0';
export const SUMS = {
  arm64: '1d64e18a3b08c9c22109179b4c7e71efee59851afdcf36a67f0dbedbb77dc509',
  amd64: '6cbee34b495083414c5d24539741b1cd0628ac96f8ee1007ca205f1a4a3f50c4',
};
export type Chip = keyof typeof SUMS;
/** The names Tauri looks for, one for each kind of Mac. */
const TARGET = { arm64: 'aarch64-apple-darwin', amd64: 'x86_64-apple-darwin' };
export const thisMac = (): Chip => (process.arch === 'arm64' ? 'arm64' : 'amd64');

/** Refuses a download that is not exactly the one that was looked at. */
export function same(bytes: Uint8Array, sum: string) {
  const got = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
  if (got !== sum) throw new Error(`The download of gh does not match its checksum: ${got}`);
}

async function download(chip: Chip, folder: string) {
  const zip = join(folder, `gh-${VERSION}-${chip}.zip`);
  if (!existsSync(zip)) {
    const name = `gh_${VERSION}_macOS_${chip}`;
    const answer = await fetch(`https://github.com/cli/cli/releases/download/v${VERSION}/${name}.zip`);
    if (!answer.ok) throw new Error(`gh could not be downloaded: ${answer.status}`);
    const bytes = await answer.bytes();
    same(bytes, SUMS[chip]);
    await Bun.write(zip, bytes);
  }
  same(await Bun.file(zip).bytes(), SUMS[chip]);
  const to = join(folder, chip);
  rmSync(to, { recursive: true, force: true });
  await $`unzip -qj ${zip} ${'*/bin/gh'} ${'*/LICENSE'} -d ${to}`;
  const program = join(folder, `gh-${TARGET[chip]}`);
  await $`cp ${join(to, 'gh')} ${program}`;
  await $`cp ${join(to, 'LICENSE')} ${join(folder, 'LICENSE')}`;
  return program;
}

/** What to add to `bundle` in Tauri's settings. Its licence asks for the notice; those of its parts are in `gh licenses`. */
export async function withGh(chips: Chip[]) {
  const folder = join(import.meta.dir, '../src-tauri/target/gh');
  mkdirSync(folder, { recursive: true });
  const programs = await Promise.all(chips.map((c) => download(c, folder)));
  if (programs.length > 1) await $`lipo -create ${programs} -output ${join(folder, 'gh-universal-apple-darwin')}`;
  return { externalBin: ['target/gh/gh'], resources: { 'target/gh/LICENSE': 'gh-LICENSE.txt' } };
}
