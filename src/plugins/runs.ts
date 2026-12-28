import { api, type Round, type Said } from '../api';
import type { Pr } from '../model';
import { askedOf, versionOf } from './asked';

/** The code of so many plugins that are off is remembered. Each change you try while writing counts as one. */
const CODES = 20;
export type Runs = ReturnType<typeof makeRuns>;

/**
 * What plugins have said since Sift opened. The same code on the same version of a PR always says the same. `changed` is
 * called after each answer, and when a plugin starts.
 */
export function makeRuns(changed: () => void) {
  const kept = new Map<string, Map<string, Said>>();
  /** Why Sift no longer runs a plugin ahead of time, by its code. That holds for every PR, wherever it works. */
  const givenUp = new Map<string, string>();
  const running = new Map<string, Promise<Said>>();
  /** The code of those that are on, which is never forgotten. */
  let on: string[] = [];
  const nameOf = (code: string, pr: Pr) => `${versionOf(pr)}\n${code}`;
  const put = (code: string, pr: Pr, said: Said) => {
    const of = kept.get(code) ?? new Map<string, Said>();
    // The one used last goes to the end.
    kept.delete(code);
    kept.set(code, of.set(versionOf(pr), said));
    const old = [...kept.keys()].filter((c) => !on.includes(c));
    if (old.length > CODES) kept.delete(old[0]!);
    return said;
  };
  const saidOn = (code: string, pr: Pr) => kept.get(code)?.get(versionOf(pr));
  /** A problem is not an answer: a busy Mac can stop a plugin that is fine, so opening the PR tries again. */
  const known = (code: string, pr: Pr) => {
    const said = saidOn(code, pr);
    return said && 'adds' in said ? said : null;
  };
  const run = (code: string, pr: Pr, keep: boolean): Promise<Said> => {
    const before = known(code, pr);
    if (before) return Promise.resolve(before);
    const key = nameOf(code, pr);
    const had = running.get(key);
    if (had) return had;
    const now = api
      .runPlugin(askedOf(pr), code, keep)
      .then(
        (adds) => put(code, pr, { adds }),
        (e) => put(code, pr, { problem: String(e) }),
      )
      .finally(() => {
        running.delete(key);
        changed();
      });
    running.set(key, now);
    changed();
    return now;
  };
  /** One plugin on many PRs, in one go. */
  const runAll = async (code: string, prs: Pr[]): Promise<Round> => {
    const said = await api.runPluginOnAll(prs.map(askedOf), code);
    for (const [i, s] of said.entries()) {
      if (s) put(code, prs[i]!, s);
      if (s && 'gaveUp' in s) givenUp.set(code, s.problem);
    }
    changed();
    return said;
  };
  return {
    /** Its answer or its problem, if it ran on this PR as it is now. */
    saidOn,
    run,
    runAll,
    gaveUpOn: (code: string) => givenUp.get(code),
    /** Whether it ran on this PR, also when that went wrong. */
    ran: (code: string, pr: Pr) => !!saidOn(code, pr),
    isRunning: (code: string, pr: Pr) => running.has(nameOf(code, pr)),
    busy: () => running.size > 0,
    keepAll: (codes: string[]) => {
      on = codes;
    },
  };
}
