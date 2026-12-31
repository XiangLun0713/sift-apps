import type { Found } from './judgement/script';
import type { ChangedFile } from './model';
import { weighed, weightOf } from './quiet/size';
import { rate, type Rated, type RiskRules } from './risk';

/** Set by `scripts/ui.ts`: other code of Sift may rate otherwise, so it never uses these. Not there in tests and while you work on Sift. */
declare const SIFT_BUILD: string | undefined;
const BUILD = typeof SIFT_BUILD === 'undefined' ? '' : SIFT_BUILD;
const KEY = 'sift.rated';
/** Written once the list has been still for this long, so opening Sift never waits for it. */
const STILL = 1000;

type Weight = { read: number; glance: number };
/** `is` stands for all that the rating was made from. */
type Kept = { is: string; rated: Rated; weight: Weight };

/** Two numbers for a text. Every letter counts. */
export function printOf(all: string[]): string {
  let [a, b] = [0x9e3779b9, 0x85ebca6b];
  for (const text of all) {
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193);
      b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
    }
    // So that no letter can go from the end of one to the start of the next.
    a = Math.imul(a ^ text.length, 0x01000193);
    b = Math.imul(b ^ text.length, 0x5bd1e995) ^ (b >>> 13);
  }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

const RISKS = ['low', 'medium', 'high'];
const isKept = (x: Partial<Kept> | null): x is Kept =>
  typeof x?.is === 'string' &&
  RISKS.includes(x.rated?.risk ?? '') &&
  Array.isArray(x.rated?.why) &&
  Number.isFinite(x.weight?.read) &&
  Number.isFinite(x.weight?.glance);

/** What was kept by the same build of Sift. Anything that cannot be read is worked out again. */
function load(build: string): Map<string, Kept> {
  try {
    const { by, all } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { by?: string; all?: Record<string, Kept> };
    if (build && by === build) return new Map(Object.entries(all ?? {}).filter(([, x]) => isKept(x)));
  } catch {
    // Then the rules run, as on the first start.
  }
  return new Map();
}

/**
 * Remembers ratings from one start of Sift to the next, because most PRs are still what they were. It is used only for
 * the same version of the PR with the same files, rules and scripts, letter for letter. Otherwise the rules run again.
 */
export function ratings(build = BUILD) {
  let old: Map<string, Kept> | undefined;
  const used = new Map<string, { is: string; rated: Rated; files: ChangedFile[] }>();
  let t: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(t);
    t = undefined;
    // Only those of this start, so what left the list is forgotten.
    const all = [...used].map(([id, { is, rated, files }]) => [id, { is, rated, weight: weightOf(files) }]);
    try {
      localStorage.setItem(KEY, JSON.stringify({ by: build, all: Object.fromEntries(all) }));
    } catch {
      // Without room for them they are worked out again.
    }
  };
  /** `head` is the version of the code, and `key` the PR, so after a push the old rating is gone. */
  const of = (key: string, head: string, files: ChangedFile[], rules: RiskRules, found: Found[]): Rated => {
    if (!build) return rate(files, rules, found);
    const texts = files.flatMap((f) => [f.path, f.status, `${f.add} ${f.del} ${f.patch === null}`, f.patch ?? '']);
    const is = `${head} ${printOf([JSON.stringify([rules, found]), ...texts])}`;
    if (!old) {
      old = load(build);
      // The window can close before that.
      addEventListener('pagehide', () => t && save());
    }
    const had = old.get(key);
    const same = had?.is === is ? had : undefined;
    if (same) weighed(files, same.weight);
    const now = used.get(key);
    const rated = same?.rated ?? (now?.is === is ? now.rated : rate(files, rules, found));
    used.set(key, { is, rated, files });
    clearTimeout(t);
    t = setTimeout(save, STILL);
    return rated;
  };
  return { of, save };
}
export const { of: ratedBefore } = ratings();
