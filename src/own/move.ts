import type { Pr, RawPr } from '../model';

export type MoveGroup = 'you' | 'ready' | 'reviewer' | 'wait';
/** What Sift can do about the next step. `fix` is work on the code, and `below` goes to the PR this one sits on. */
export type Does = 'merge' | 'fix' | 'log' | 'changes' | 'reply' | 'ask' | 'nudge' | 'below';
/** Whose turn it is on a PR of yours, the one thing that comes next, and what does it when Sift can. */
export type Move = { group: MoveGroup; step: string; does?: Does };
export const MOVES: [MoveGroup, string][] = [
  ['you', 'Your move'],
  ['ready', 'Ready to merge'],
  ['reviewer', 'With a reviewer'],
  ['wait', 'Waiting for checks or another PR'],
];

export const names = (all: string[]) => (all.length > 2 ? `${all[0]} and ${all.length - 1} others` : all.join(' and '));

const AGENTS: [RegExp, string][] = [
  [/^claude\//, 'Claude'],
  [/^codex\//, 'Codex'],
  [/^copilot\//, 'Copilot'],
  [/^cursor\//, 'Cursor'],
  [/^devin\//, 'Devin'],
];
/** The agent that opened a PR: a bot, or one that used your login and gave the branch its own name. */
export function agentOf(raw: RawPr): string | null {
  const known = AGENTS.find(([branch]) => branch.test(raw.headRefName))?.[1];
  return known ?? (raw.author?.__typename === 'Bot' ? raw.author.login : null);
}

const asked = (raw: RawPr) =>
  raw.reviewRequests.nodes
    .map((n) => n.requestedReviewer?.login ?? n.requestedReviewer?.slug)
    .filter((x) => !!x) as string[];

/** Threads where someone else, and not a bot, had the last word. */
export const unanswered = (raw: RawPr, me: string) =>
  raw.reviewThreads.nodes
    .filter((t) => !t.isResolved)
    .map((t) => ({ id: t.id, last: t.comments.nodes.at(-1)?.author }))
    .filter(({ last }) => last?.__typename !== 'Bot' && last?.login !== me)
    .map(({ id, last }) => ({ id, who: last?.login ?? 'ghost' }));

const you = (step: string, does?: Does): Move => ({ group: 'you', step, ...(does && { does }) });
const wait = (step: string): Move => ({ group: 'wait', step });

/** Sift merges and changes only what you opened, so for an agent's PR your part is the review. */
function agentMove(p: Pr): Move {
  const last = p.raw.viewerLatestReview;
  if (!last || last.state === 'COMMENTED') return you('Look at it first');
  if (last.commit?.oid !== p.raw.headRefOid) return you('Look at what changed');
  if (last.state !== 'APPROVED') return wait(`${p.author} has changes to make`);
  if (p.raw.mergeable === 'CONFLICTING') return you(`Ask ${p.author} to resolve the conflicts`);
  if (p.ci === 'failing') return you(`Ask ${p.author} to fix the checks`);
  if (p.ci === 'running') return wait('Checks are running');
  if (p.raw.reviewDecision === 'REVIEW_REQUIRED') return { group: 'reviewer', step: 'Needs another review' };
  return { group: 'ready', step: 'Merge it on GitHub' };
}

/** The first that applies wins, so a PR has exactly one move. */
export function moveOf(p: Pr): Move {
  const { raw, author: me } = p;
  if (!p.own) return agentMove(p);
  if (raw.isInMergeQueue) return wait('In the merge queue');
  if (raw.mergeable === 'CONFLICTING') return you(`Resolve the conflicts with ${raw.baseRefName}`, 'fix');
  if (p.ci === 'failing') return you('Fix the failed checks', 'log');
  const who = asked(raw);
  const against = raw.latestReviews.nodes
    .filter((r) => r.state === 'CHANGES_REQUESTED')
    .map((r) => r.author?.login ?? 'ghost')
    .filter((x) => !who.includes(x));
  if (against.length) return you(`Make the changes ${names(against)} asked for`, 'changes');
  const open = [...new Set(unanswered(raw, me).map((t) => t.who))];
  if (open.length) return you(`Reply to ${names(open)}`, 'reply');

  const running = p.ci === 'running' && wait('Checks are running');
  if (raw.isDraft) return running || you('Mark it ready for review', 'merge');
  if (raw.reviewDecision === 'APPROVED' || (!raw.reviewDecision && p.approvals > 0)) {
    if (p.parent) return { ...wait(`Merge #${p.parent.split('#')[1]} first`), does: 'below' };
    if (raw.autoMergeRequest) return wait('GitHub merges it when ready');
    return running || { group: 'ready', step: 'Merge it', does: 'merge' };
  }
  if (who.length) return { group: 'reviewer', step: `Waiting for ${names(who)}` };
  if (running) return running;
  // People who have reviewed are not asked any more, so nothing happens until you ask again.
  const before = raw.latestReviews.nodes
    .filter((r) => r.author?.__typename !== 'Bot' && r.author?.login !== me && r.state !== 'APPROVED')
    .map((r) => r.author?.login ?? 'ghost');
  return you(before.length ? `Ask ${names(before)} to look again` : 'Ask someone to review it', 'ask');
}

/** Since when each reviewer has had it: the last time they were asked, but not before it left draft. */
export function waits(raw: RawPr): { who: string; since: number }[] {
  const events = raw.timelineItems?.nodes ?? [];
  const at = (e: { createdAt?: string } | undefined) => Date.parse(e?.createdAt ?? '') || 0;
  const ready = Math.max(0, ...events.filter((e) => e.__typename === 'ReadyForReviewEvent').map(at));
  return asked(raw).flatMap((who) => {
    const last = events.findLast((e) => (e.requestedReviewer?.login ?? e.requestedReviewer?.slug) === who);
    return last ? [{ who, since: Math.max(ready, at(last)) }] : [];
  });
}

export const DAY = 864e5;
/** Reviewers who have had it for a day or longer, the longest first. */
export const late = (raw: RawPr, now: number) =>
  waits(raw)
    .filter((w) => now - w.since >= DAY)
    .sort((a, b) => a.since - b.since);
export const daysOf = (since: number, now: number) => {
  const n = Math.floor((now - since) / DAY);
  return n === 1 ? '1 day' : `${n} days`;
};

/** Whether a person other than the author has looked at it. An answer of the author counts as a review at GitHub. */
export const isLookedAt = (raw: RawPr) =>
  raw.latestReviews.nodes.some((r) => r.author?.__typename !== 'Bot' && r.author?.login !== raw.author?.login);
