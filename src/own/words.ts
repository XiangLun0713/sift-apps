import { minutes } from '../focus';
import { toAddress } from '../links/address';
import { called, type Pr } from '../model';
import { lay, tally } from '../quiet/lay';
import { daysOf, isLookedAt, late, moveOf, names } from './move';

const time = (p: Pr) => (minutes(p) === 1 ? '1 minute' : `${minutes(p)} minutes`);
const team = (p: Pr, who: string) =>
  p.raw.reviewRequests.nodes.some((n) => n.requestedReviewer?.slug === who && !n.requestedReviewer.login);
/** GitHub tells a team only when its organisation is in front. */
const at = (p: Pr, who: string) => `@${team(p, who) ? `${p.raw.repository.owner.login}/` : ''}${who}`;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const FEW = 30;
/** How small it is, by what is left to read once lines that only moved or got another name are out. */
function howBig(p: Pr): string {
  if (p.files) lay(p.files);
  const all = (p.files ?? []).map(tally);
  const [read, quiet] = [all.reduce((n, t) => n + t.read, 0), all.reduce((n, t) => n + t.quiet, 0)];
  if (read && quiet > read && quiet >= 20)
    return `Of ${read + quiet} changed lines, only ${read} ${read === 1 ? 'needs' : 'need'} reading.`;
  return read && read <= FEW ? `It is only ${count(read, 'changed line')}.` : `It takes about ${time(p)}.`;
}

/** A line of a PR as a link in Markdown. Only its words when the window cannot work out GitHub's address for it. */
export async function lineLink(p: Pr, path: string, line: number): Promise<string> {
  const says = `${path}, line ${line}`;
  try {
    const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
    const id = [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const { owner, name } = p.raw.repository;
    const spot = { kind: 'file', id, line, side: 'RIGHT' } as const;
    return `[${says}](${toAddress({ owner: owner.login, repo: name, number: p.n, spot })})`;
  } catch {
    return says;
  }
}

/**
 * A nudge asks the reviewers who have had a PR for a day for one small thing: how small it is, where to start, and
 * what waits for it. A wish for "a review" is easy to put off.
 */
export function nudge(p: Pr, now: number, above: number, place?: string): string {
  const who = late(p.raw, now).map((w) => at(p, w.who));
  return [
    `Hi ${who.join(' ')}, could you take ${isLookedAt(p.raw) ? 'another' : 'a first'} look at this?`,
    howBig(p),
    place && `A good place to start is ${place}.`,
    above > 0 && `${count(above, 'more pull request')} ${above === 1 ? 'waits' : 'wait'} on it.`,
  ]
    .filter(Boolean)
    .join(' ');
}
/** The same for a chat app, which knows no Markdown and not which PR it is about. */
export const forChat = (p: Pr, text: string) =>
  text.trim() &&
  `${text.trim().replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '$1')}\n${called(p.key)} ${p.title}\n${p.raw.url}`;

const LARGEST = 3;
/** Your PRs that a reviewer has had for a day or longer. */
export const slowOnes = (mine: Pr[], now: number) =>
  mine.filter((p) => p.own && moveOf(p).group === 'reviewer' && late(p.raw, now).length);

/** The PRs of yours that hold up the most: those others sit on first, then the longest wait. */
export function stuck(mine: Pr[], now: number): Pr[] {
  const above = (p: Pr): number => mine.filter((x) => x.parent === p.key && x !== p).length;
  const since = (p: Pr) => late(p.raw, now)[0]?.since ?? now;
  return slowOnes(mine, now)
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
