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

/** What the files hold, as a SHA-256 name, so no other files can pass for them. */
const names = new WeakMap<ChangedFile[], string>();
/** Names the files as they come in, away from the page. Without a name they are rated each time. */
export async function nameFiles(files: ChangedFile[], build = BUILD): Promise<ChangedFile[]> {
  if (!build) return files;
  try {
    const text = JSON.stringify(files);
    const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    names.set(files, Array.from(new Uint8Array(sum), (n) => n.toString(16).padStart(2, '0')).join(''));
  } catch {
    // The rules run, as on the first start.
  }
  return files;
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
 * Remembers ratings from one start of Sift to the next, because most PRs are still what they were. One is used
 * only for the same files, rules and finds of your scripts. Otherwise the rules run again.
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
  /** `key` is the PR, and has one rating at a time. */
  const of = (key: string, files: ChangedFile[], rules: RiskRules, found: Found[]): Rated => {
    const name = names.get(files);
    if (!build || !name) return rate(files, rules, found);
    const is = `${name} ${JSON.stringify([rules, found])}`;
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
