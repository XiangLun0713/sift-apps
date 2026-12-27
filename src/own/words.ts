import { minutes } from '../focus';
import { called, type Pr } from '../model';
import { daysOf, late, moveOf, names } from './move';

const time = (p: Pr) => (minutes(p) === 1 ? '1 minute' : `${minutes(p)} minutes`);
const team = (p: Pr, who: string) =>
  p.raw.reviewRequests.nodes.some((n) => n.requestedReviewer?.slug === who && !n.requestedReviewer.login);
/** GitHub tells a team only when its organisation is in front. */
const at = (p: Pr, who: string) => `@${team(p, who) ? `${p.raw.repository.owner.login}/` : ''}${who}`;

/** One friendly line for the reviewers who have had a PR for a day. `mention` is for a comment on GitHub. */
export function nudge(p: Pr, now: number, mention: boolean): string {
  const who = late(p.raw, now).map((w) => w.who);
  const place = p.reading?.places[0];
  return [
    `Hi ${mention ? who.map((w) => at(p, w)).join(' ') : names(who)},`,
    `${mention ? 'this' : called(p.key)} is waiting for your review. It takes about ${time(p)}.`,
    ...(place ? [`The part to look at is ${place.path}, line ${place.line}.`] : []),
    ...(mention ? [] : [p.raw.url]),
  ].join(' ');
}

const LARGEST = 3;
/** The PRs of yours that hold up the most: those others sit on first, then the longest wait. */
export function stuck(mine: Pr[], now: number): Pr[] {
  const above = (p: Pr): number => mine.filter((x) => x.parent === p.key && x !== p).length;
  const since = (p: Pr) => late(p.raw, now)[0]?.since ?? now;
  return mine
    .filter((p) => p.own && moveOf(p).group === 'reviewer' && late(p.raw, now).length)
    .sort((a, b) => above(b) - above(a) || since(a) - since(b))
    .slice(0, LARGEST);
}

/** One message for everyone, instead of one for each PR. Empty when nothing is stuck. */
export function digest(mine: Pr[], now: number): string {
  const all = stuck(mine, now);
  if (!all.length) return '';
  const line = (p: Pr) => {
    const w = late(p.raw, now);
    return `${called(p.key)} ${p.title}\n${names(w.map((x) => x.who))}, about ${time(p)}. Waiting ${daysOf(w[0]!.since, now)}.\n${p.raw.url}`;
  };
  return `Still waiting for a review:\n\n${all.map(line).join('\n\n')}`;
}
