import { unseenSince } from '../day/firstLook';
import { left } from '../day/TimeChoice';
import { minutes } from '../focus';
import type { Item } from '../groups';
import type { Section } from '../List';
import type { Pr, RawPr } from '../model';
import { daysOf, late, moveOf } from '../own/move';

type Done = Record<string, string>;
const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** `id` is what to select, and `group` the group of the list it stands in. `on` when you were in it before. */
export type First = { id: string; group: string; pr: Pr; on: boolean };
/** The one to start with: the one you left undecided, or else the top of your list. `all` are the groups that need you. */
export function firstOf(all: Section[], done: Done, last: string | null): First | null {
  const open = all.flatMap(({ id: group, items }) =>
    items.flatMap((i) => {
      const prs = i.prs.filter((p) => !done[p.key]);
      const [pr] = prs;
      if (!pr) return [];
      const left = prs.find((p) => p.key === last);
      if (left) return [{ id: left.key, group, pr: left, on: true }];
      return [last === `stack:${i.id}` ? { id: last, group, pr, on: true } : { id: pr.key, group, pr, on: false }];
    }),
  );
  return open.find((f) => f.on) ?? open[0] ?? null;
}

const WHY: Record<string, string> = {
  reply: 'Someone there has replied to you.',
  again: 'It has changed since your review.',
  unblocks: 'Other work waits for it.',
};
/** Why this one, and about how long it takes. `now` says how long nobody has looked at it. */
export function whyWords({ group, pr }: First, now = 0): string {
  const [first] = pr.why;
  const risk = pr.risk && first ? `The risk is ${pr.risk}: ${lower(first)}.` : 'Its risk is not known yet.';
  const since = unseenSince(pr, now);
  const waits = since && `${pr.author} has waited ${daysOf(since, now)}, and nobody has looked at it yet.`;
  return `${WHY[group] ?? (waits || risk)} About ${count(minutes(pr), 'minute')}.`;
}

/** What happened after a moment: PRs that are new, replies, and PRs that changed after your review. */
export type Changes = { fresh: number; replies: number; again: number };
const after = (at: string | undefined, since: number) => Date.parse(at ?? '') > since;
/** When you were asked. A PR can be old and still be new to you. */
const askedAfter = (raw: RawPr, me: string, since: number) =>
  after(raw.createdAt, since) ||
  !!raw.timelineItems?.nodes.some((e) => e.requestedReviewer?.login === me && after(e.createdAt, since));
/** Every comment comes with its author, so what you wrote yourself is never news. Nor is what a bot wrote. */
const repliesIn = (raw: RawPr, me: string, since: number) =>
  raw.reviewThreads.nodes
    .filter(({ comments: { nodes } }) => raw.author?.login === me || nodes.some((c) => c.author?.login === me))
    .flatMap((t) => t.comments.nodes)
    .filter((c) => c.author?.login !== me && c.author?.__typename !== 'Bot' && after(c.createdAt, since)).length;

export function changesOf(items: Item[], mine: Item[], me: string, since: number): Changes {
  const asked = items.filter((i) => i.group !== 'later').flatMap((i) => i.prs);
  const own = mine.flatMap((i) => i.prs);
  // An agent's PR can be in both lists.
  const every = [...new Map([...asked, ...own].map((p) => [p.key, p])).values()];
  const fresh = asked.filter((p) => askedAfter(p.raw, me, since));
  return {
    fresh: fresh.length,
    replies: every.reduce((n, p) => n + repliesIn(p.raw, me, since), 0),
    again: asked.filter((p) => p.again && after(p.raw.updatedAt, since) && !fresh.includes(p)).length,
  };
}
export const hasNews = (c: Changes) => c.fresh + c.replies + c.again > 0;

/** One of the three places: a few words, and what belongs to them. */
export type Place = { says: string; more: string };
export function changedWords(c: Changes | null): Place {
  if (!c) return { says: 'Nothing yet', more: 'Sift tells you from your next visit' };
  const words = [
    c.fresh && `${c.fresh} new`,
    c.replies && count(c.replies, 'reply', 'replies'),
    c.again && `${c.again} changed`,
  ].filter(Boolean);
  return { says: words.join(', ') || 'Nothing new', more: 'Since you last looked' };
}

const isMove = (p: Pr) => ['you', 'ready'].includes(moveOf(p).group);
export function yoursWords(items: Item[], mine: Item[], done: Done): Place {
  const { count: n, words } = left(items, done, false);
  const own = mine.flatMap((i) => i.prs).filter((p) => p.own && !done[p.key] && isMove(p)).length;
  const time = words.split(', ')[1];
  return {
    says: `${n} to review`,
    more: [time, own ? `${own} of yours ${own === 1 ? 'needs' : 'need'} you` : 'Nothing of yours is stuck']
      .filter(Boolean)
      .join(', '),
  };
}
export function othersWords(mine: Item[], done: Done, now: number): Place {
  const out = mine.flatMap((i) => i.prs).filter((p) => p.own && !done[p.key] && !isMove(p));
  const [first] = out.flatMap((p) => late(p.raw, now)).sort((a, b) => a.since - b.since);
  return {
    says: out.length ? `${out.length} of yours` : 'None of yours',
    more: first
      ? `${first.who} has had one for ${daysOf(first.since, now)}`
      : out[0]
        ? moveOf(out[0]).step
        : 'Nobody has work of yours',
  };
}
