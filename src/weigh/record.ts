import type { Truer, Weighed } from '../api';
import { type Address, pasted } from '../links/address';
import { nameOf } from '../model';
import type { ChangedFile } from '../model';
import { kindOf } from '../risk';
import { weigh } from './weigh';

/** Tests, docs and generated files can't do any of what is asked about, so Claude is not asked about them alone. */
export const worthAsking = (files: ChangedFile[] | null) => !!files?.some((f) => kindOf(f.path) === 'code');

export const idOf = (w: Weighed) => `${w.pr}@${w.code}`;
export const differs = (w: Weighed) => weigh(w.said).risk !== w.first.risk;

/** What you have not decided on comes first. What is on screen keeps its place, and news goes below it. */
export function inOrder(shown: Weighed[], now: Weighed[]): Weighed[] {
  const left = new Map(now.map((w) => [idOf(w), w]));
  const still = shown.flatMap((w) => {
    const same = left.get(idOf(w));
    left.delete(idOf(w));
    return same ? [same] : [];
  });
  const news = [...left.values()];
  return [...still, ...news.filter((w) => !w.truer), ...news.filter((w) => w.truer)];
}

const prs = (n: number) => `${n} ${n === 1 ? 'PR' : 'PRs'}`;
const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
export function summary(all: Weighed[]): string {
  if (!all.length) return 'Nothing to compare yet.';
  const apart = all.filter(differs);
  const right = (who: Truer) => apart.filter((w) => w.truer === who).length;
  const [first, second] = [right('first'), right('second')];
  const agreed = `The two agree on ${all.length - apart.length} of ${prs(all.length)}.`;
  if (!first && !second) return agreed;
  return `${agreed} Where they differ, you said that Sift’s rules were right ${times(first)} and the second judgement ${times(second)}.`;
}

/** What one question costs on average, or that nobody knows. */
export function cost(all: Weighed[]): string {
  const known = all.flatMap((w) => (w.said.usd === null ? [] : [w.said.usd]));
  if (!known.length) return 'What that costs is not known yet.';
  const mean = known.reduce((sum, usd) => sum + usd, 0) / known.length;
  return `So far that cost US$${mean.toFixed(mean < 0.1 ? 3 : 2)} on average.`;
}

/** The PRs named in what you typed, by a link or as "acme/web#12", once each. */
export function namedIn(text: string): Pick<Address, 'owner' | 'repo' | 'number'>[] {
  const short = [...text.matchAll(/(?:^|[\s,;])([\w-][\w.-]*)\/([\w.-]+)#([1-9]\d{0,9})(?![\w-])/g)].map((m) => ({
    owner: m[1]!,
    repo: m[2]!,
    number: Number(m[3]),
  }));
  const all = [...pasted(text), ...short].map(({ owner, repo, number }) => ({ owner, repo, number }));
  return [...new Map(all.map((p) => [nameOf(p.owner, p.repo, p.number).toLowerCase(), p])).values()];
}
