import { mechanical } from './mechanical';
import type { ChangedFile } from './model';

export type RiskRules = { high?: { label: string; path: string }[]; shared?: string[] };
/** What makes a change high risk unless you set your own rules. The paths are regular expressions. */
export const RULES: Required<RiskRules> = {
  high: [
    { label: 'Sign-in and permissions', path: '(^|[/_.-])(auth|login|signin|session|permissions?|roles?)([/_.-]|$)' },
    { label: 'Payments', path: '(payment|billing|checkout|invoice)' },
    { label: 'Secrets and encryption', path: '(secret|credential|crypto|encrypt|keychain)' },
    { label: 'Database changes', path: '(^|/)(migrations?|schema)(/|\\.)' },
  ],
  shared: [],
};
/** A rule that is not a valid expression matches nothing, so a typing mistake cannot stop the app. */
const fits = (path: string) => {
  try {
    return new RegExp(path, 'i');
  } catch {
    return /$^/;
  }
};
export type Risk = 'low' | 'medium' | 'high';
export type Kind = 'code' | 'test' | 'doc' | 'generated';

const TEST = /(^|\/)(__tests?__|__mocks__|e2e)\/|\.(spec|test)\.[cm]?[jt]sx?$/;
const DOC = /\.mdx?$|(^|\/)(docs|openwiki)\//;
const GENERATED =
  /(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|Podfile\.lock)$|\.(snap|svg)$|(^|\/)generated\//;
/** Dev tooling and settings that never reach a customer. */
const TOOLING =
  /\.stories\.tsx?$|(^|\/)ai\/|^(scripts|\.agents|\.claude|\.storybook|\.changeset)\/|^(knip\.config\.ts|AGENTS\.md|CLAUDE\.md|mise\.toml|\.gitignore)$/;
const NATIVE = /^(ios|android|modules|targets|plugins|patches)\/|^packages\/[^/]+\/(ios|android)\//;
const RELEASE = /^\.github\/workflows\/.*(build|release|deploy|merge-queue|submit|publish)|^eas\.json$/;

export const kindOf = (path: string): Kind =>
  GENERATED.test(path) ? 'generated' : TEST.test(path) ? 'test' : DOC.test(path) ? 'doc' : 'code';
const ships = (f: ChangedFile) => kindOf(f.path) === 'code' && !TOOLING.test(f.path);
const count = (files: ChangedFile[]) => files.reduce((sum, f) => sum + f.add + f.del, 0);

const rated = new WeakMap<ChangedFile[], string | null>();
/** Fixed rules only, so nothing written in a PR can change its rating. */
export function rate(files: ChangedFile[], rules: RiskRules): { risk: Risk; why: string[] } {
  if (!files.length) return { risk: 'medium', why: ['No changed files to rate'] };
  const shipped = files.filter(ships);
  const lines = count(shipped);
  const why = (rules.high ?? [])
    .filter((r) => {
      const path = fits(r.path);
      return shipped.some((f) => path.test(f.path));
    })
    .map((r) => r.label);
  if (files.some((f) => NATIVE.test(f.path) && !DOC.test(f.path))) why.push('Native code');
  if (files.some((f) => RELEASE.test(f.path))) why.push('Release workflow');
  if (lines > 800) why.push(`${lines} lines of shipped code`);
  if (why.length) return { risk: 'high', why };
  if (!shipped.length) return { risk: 'low', why: ['No shipped code: only scripts, tests or docs'] };
  const shared = (rules.shared ?? []).some((r) => {
    const path = fits(r);
    return shipped.some((f) => path.test(f.path));
  });
  const size = `${lines} ${lines === 1 ? 'line' : 'lines'} of shipped code`;
  if (lines <= 50 && !shared && files.some((f) => TEST.test(f.path)))
    return { risk: 'low', why: [`${size}, with tests`] };
  if (!rated.has(files)) rated.set(files, mechanical(shipped));
  const only = rated.get(files);
  if (only) return { risk: 'low', why: [`${size}, but a mechanical change: ${only}`] };
  return { risk: 'medium', why: shared ? [size, 'App-wide code'] : [size] };
}

const RANK = { low: 0, medium: 1, high: 2 };
export const rank = (r: Risk | null) => (r ? RANK[r] : 1);
