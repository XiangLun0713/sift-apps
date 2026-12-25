/** Builds Sift for this Mac. With an Apple Development certificate, which a free Apple ID gives, macOS also allows its alerts. */
import { $ } from 'bun';
import { thisMac, withGh } from './gh';

const found = await $`/usr/bin/security find-identity -v -p codesigning`.nothrow().quiet().text();
const signingIdentity = found.includes('Apple Development') ? 'Apple Development' : '-';
const bundle = { macOS: { signingIdentity }, ...(await withGh([thisMac()])) };
await $`bunx tauri build --bundles app --config ${JSON.stringify({ bundle })}`;
