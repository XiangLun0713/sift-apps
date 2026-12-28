import { useMemo } from 'react';
import { api, type Round, type Said } from '../api';
import { nameOf, type Pr } from '../model';
import { askedOf } from './asked';

/** The code of so many plugins is remembered. Each change you try while writing counts as one. */
const CODES = 20;
export type Runs = ReturnType<typeof runs>;

/** What plugins have said since Sift opened. The same code on the same version of a PR always says the same. */
function runs() {
  const kept = new Map<string, Map<string, Said>>();
  const running = new Map<string, Promise<Said>>();
  const versionOf = (pr: Pr) => {
    const { owner, repo, number, ...rest } = askedOf(pr);
    return JSON.stringify([nameOf(owner, repo, number), ...Object.values(rest)]);
  };
  const put = (code: string, pr: Pr, said: Said) => {
    const of = kept.get(code) ?? new Map<string, Said>();
    // The one used last goes to the end.
    kept.delete(code);
    kept.set(code, of.set(versionOf(pr), said));
    if (kept.size > CODES) kept.delete(kept.keys().next().value!);
    return said;
  };
  /** A problem is not an answer: a busy Mac can stop a plugin that is fine, so opening the PR tries again. */
  const known = (code: string, pr: Pr) => {
    const said = kept.get(code)?.get(versionOf(pr));
    return said && 'parts' in said ? said : null;
  };
  const run = (code: string, pr: Pr, keep: boolean): Promise<Said> => {
    const before = known(code, pr);
    if (before) return Promise.resolve(before);
    const key = `${versionOf(pr)}\n${code}`;
    const now =
      running.get(key) ??
      api
        .runPlugin(askedOf(pr), code, keep)
        .then(
          (parts) => put(code, pr, { parts }),
          (e) => put(code, pr, { problem: String(e) }),
        )
        .finally(() => running.delete(key));
    running.set(key, now);
    return now;
  };
  /** One plugin on many PRs, in one go. */
  const runAll = async (code: string, prs: Pr[]): Promise<Round> => {
    const said = await api.runPluginOnAll(prs.map(askedOf), code);
    for (const [i, s] of said.entries()) if (s) put(code, prs[i]!, s);
    return said;
  };
  return {
    known,
    run,
    runAll,
    /** Whether it ran on this PR, also when that went wrong. */
    ran: (code: string, pr: Pr) => !!kept.get(code)?.has(versionOf(pr)),
    busy: () => running.size > 0,
  };
}
export const useRuns = () => useMemo(runs, []);
