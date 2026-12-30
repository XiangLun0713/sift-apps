import { type Fact, factsFrom, factsOf } from './facts';
import { type Finding, findingsOf } from './findings';
import { freshLines } from './fresh';
import type { Found } from './judgement/script';
import { mechanical } from './mechanical';
import type { ChangedFile } from './model';
import { toRead } from './quiet/size';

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
export const fits = (path: string) => {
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
export const LOCK = /(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|Podfile\.lock)$/;
const GENERATED = /\.(snap|svg)$|(^|\/)generated\//;
/** What AI agents obey on the computer of whoever opens the code. */
const AGENTS = /(^|\/)(\.claude|\.agents)\/|(^|\/)(AGENTS|CLAUDE)\.md$/;
const SETTINGS = /^\.github\/|\.(jsonc?|ya?ml|toml|lock)$/;
/** Dev tooling and settings that never reach a customer. */
const TOOLING =
  /\.stories\.tsx?$|(^|\/)ai\/|^(scripts|\.agents|\.claude|\.storybook|\.changeset)\/|^(knip\.config\.ts|AGENTS\.md|CLAUDE\.md|mise\.toml|\.gitignore)$/;
const NATIVE = /^(ios|android|modules|targets|plugins|patches)\/|^packages\/[^/]+\/(ios|android)\//;
const RELEASE = /^\.github\/workflows\/.*(build|release|deploy|merge-queue|submit|publish)|^eas\.json$/;

export const kindOf = (path: string): Kind =>
  LOCK.test(path) || GENERATED.test(path) ? 'generated' : TEST.test(path) ? 'test' : DOC.test(path) ? 'doc' : 'code';
export const ships = (f: ChangedFile) => kindOf(f.path) === 'code' && !TOOLING.test(f.path);
const count = (files: ChangedFile[]) => files.reduce((sum, f) => sum + f.add + f.del, 0);

/** What the files that do not ship are, in words that stay true for each of them. */
function quiet(files: ChangedFile[]): string {
  const is = (f: ChangedFile) => {
    const kind = kindOf(f.path);
    if (kind !== 'code') return { test: 'tests', doc: 'docs', generated: 'generated files' }[kind];
    if (/^scripts\//.test(f.path)) return 'scripts';
    // It may be the product itself, so it is not called tooling.
    return /(^|\/)ai\//.test(f.path) ? 'files in an ai folder' : 'tooling';
  };
  const found = new Set(files.map(is));
  const names = ['files in an ai folder', 'scripts', 'tooling', 'tests', 'docs', 'generated files'].filter((n) =>
    found.has(n),
  );
  const last = names.pop();
  return `Only ${names.length ? `${names.join(', ')} and ` : ''}${last} changed`;
}

const seen = new WeakMap<ChangedFile[], Fact[]>();
/** What the paths and the diff show. It can hold a change back from low, and nothing else. */
function facts(files: ChangedFile[], shipped: ChangedFile[]): Fact[] {
  const had = seen.get(files);
  if (had) return had;
  const tests = files.filter((f) => kindOf(f.path) === 'test');
  const now = [
    ...(files.some((f) => LOCK.test(f.path))
      ? [{ says: 'A lockfile changed, so package code can change with no diff to read' }]
      : []),
    ...(files.some((f) => AGENTS.test(f.path)) ? [{ says: 'Changes what AI agents are told or allowed to do' }] : []),
    ...factsOf(shipped, tests),
  ];
  seen.set(files, now);
  return now;
}

/** The sensitive parts a change touches, by name: your rules, then what every app has. */
export function areasOf(files: ChangedFile[], rules: RiskRules): string[] {
  const shipped = files.filter(ships);
  const areas = (rules.high ?? [])
    .filter((r) => {
      const path = fits(r.path);
      return shipped.some((f) => path.test(f.path));
    })
    .map((r) => r.label);
  if (files.some((f) => NATIVE.test(f.path) && !DOC.test(f.path))) areas.push('Native code');
  if (files.some((f) => RELEASE.test(f.path))) areas.push('Release workflow');
  return areas;
}

const LARGE = 800;
/** With a test, a change up to this size can be low. */
const SMALL = 50;
const counted = new WeakMap<ChangedFile[], number>();
/** The lines that are really new, worked out once. It is asked only of a large change. */
function fresh(files: ChangedFile[], shipped: ChangedFile[]): number {
  const now = counted.get(files) ?? freshLines(shipped);
  counted.set(files, now);
  return now;
}

/** What was found, each thing once, with the loud ones first. */
function told(found: Finding[]): string[] {
  const all = [...new Set([...found].sort((a, b) => Number(b.loud) - Number(a.loud)).map((f) => f.says))];
  return all.length > 3 ? [...all.slice(0, 3), `${all.length - 3} more in the new lines`] : all;
}

const { format: number } = new Intl.NumberFormat('en-GB');
const rated = new WeakMap<ChangedFile[], string | null>();
/** Why the whole change is mechanical, worked out once. However few of its lines are new, a large one never is. */
function mechanicalOf(files: ChangedFile[], shipped: ChangedFile[]): string | null {
  if (!rated.has(files)) rated.set(files, mechanical(shipped));
  return rated.get(files)!;
}
function byFacts(files: ChangedFile[], rules: RiskRules, scripted: Found[] = []): { risk: Risk; why: string[] } {
  if (!files.length) return { risk: 'medium', why: ['No changed files to rate'] };
  const shipped = files.filter(ships);
  const lines = count(shipped);
  const what = shipped.some((f) => SETTINGS.test(f.path)) ? 'code and settings' : 'shipped code';
  const large = lines > LARGE;
  const news = large ? fresh(files, shipped) : lines;
  const only = large ? null : mechanicalOf(files, shipped);
  const read = large || only ? lines : (toRead(files, shipped) ?? lines);
  const part = news !== lines ? `, ${news ? number(news) : 'none'} of them new` : '';
  // A few quiet lines say little. When most are, the size alone would mislead.
  const loud = read * 2 <= lines ? `, ${read ? number(read) : 'none'} of them to read` : '';
  const size = `${number(lines)} ${lines === 1 ? 'line' : 'lines'} of ${what}${part}${loud}`;
  const found = [...facts(files, shipped), ...factsFrom(scripted)];
  const also = found.map((f) => f.says);
  const why = areasOf(files, rules);
  if (news > LARGE) why.push(size);
  if (why.length) return { risk: 'high', why: [...why, ...also] };
  if (!shipped.length) {
    // A lockfile and what agents obey are named by their own fact.
    const named = files.some((f) => LOCK.test(f.path) || AGENTS.test(f.path));
    return { risk: found.length ? 'medium' : 'low', why: [...(named ? [] : [quiet(files)]), ...also] };
  }
  const shared = (rules.shared ?? []).some((r) => {
    const path = fits(r);
    return shipped.some((f) => path.test(f.path));
  });
  const tested = files.some((f) => kindOf(f.path) === 'test' && f.status !== 'removed' && f.add);
  if (lines <= SMALL && !shared && tested)
    return found.length
      ? { risk: 'medium', why: [...also, `${size}, with tests`] }
      : { risk: 'low', why: [`${size}, with tests`] };
  // A rename takes an export away too, and the whole diff shows that it is only a rename.
  if (only && found.every((f) => f.renames))
    return { risk: 'low', why: [`${size}, but a mechanical change: ${only}`, ...also] };
  // What makes it differ from the next one comes first, and its size last, because every change has one.
  const reasons = [...also, ...(shared ? ['App-wide code'] : [])];
  return {
    risk: 'medium',
    why: [
      ...reasons,
      `${size}${lines <= SMALL && !tested && shipped.some((f) => !SETTINGS.test(f.path)) ? ', without tests' : ''}`,
    ],
  };
}

export type Rated = {
  risk: Risk;
  why: string[] /** The rating without the findings, when they raised it. */;
  was?: Risk;
};
/**
 * Fixed rules only, so nothing written in a PR can talk its rating down. What your scripts found counts as facts, and
 * what the new lines do can only raise what the rest comes to. The reason that says most comes first.
 */
export function rate(files: ChangedFile[], rules: RiskRules, scripted: Found[] = []): Rated {
  const { risk: was, why } = byFacts(files, rules, scripted);
  const found = findingsOf(files, ships);
  if (!found.length) return { risk: was, why };
  const risk = found.some((f) => f.loud) ? 'high' : was === 'low' ? 'medium' : was;
  // The part of the code it is in goes first, because you chose what counts there.
  const areas = areasOf(files, rules).length;
  return { risk, why: [...why.slice(0, areas), ...told(found), ...why.slice(areas)], ...(risk !== was && { was }) };
}

/**
 * The rating as the question about a stack has always worded it, with every line of a large change counted and without the findings. The answer
 * is stored by that text, so another word would make everyone pay for it again. It is for that text alone.
 */
export const riskInQuestion = (p: { risk: Risk | null; was?: Risk; files: ChangedFile[] | null }) =>
  count((p.files ?? []).filter(ships)) > LARGE ? 'high' : (p.was ?? p.risk);

const RANK = { low: 0, medium: 1, high: 2 };
export const rank = (r: Risk | null) => (r ? RANK[r] : 1);
