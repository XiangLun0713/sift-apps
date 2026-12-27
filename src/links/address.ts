import type { PrRef } from '../api';

/** The place inside a PR that a link points at. Comment numbers are GitHub's database ids, kept as text. */
export type Spot =
  | { kind: 'comment' | 'line comment' | 'review' | 'commit'; id: string }
  | { kind: 'file'; id: string; line: number | null; side: 'LEFT' | 'RIGHT' };
export type Address = PrRef & { spot: Spot | null };

const WRAPPED = '.safelinks.protection.outlook.com';
// Two links pasted into one line can touch, so a new one also ends the one before.
const LINK = /https:\/\/(?:(?!https:\/\/)[^\s<>"'`\])}])+/g;
const PAGE = /^\/([\w-][\w.-]{0,99})\/([\w-][\w.-]{0,99})\/pull\/([1-9]\d{0,9})(?:\/(.*))?$/;

/**
 * Outlook hides the real address inside its own. It is only read here, never visited.
 * Null for anything that is not a plain https address.
 */
function unwrap(text: string): URL | null {
  // Copied from the source of a mail, the parts are joined by &amp;.
  let next = text.replaceAll('&amp;', '&');
  // A forwarded mail can be wrapped again.
  for (let i = 0; i < 4; i++) {
    const url = URL.canParse(next) ? new URL(next) : null;
    if (url?.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (!url.hostname.endsWith(WRAPPED)) return url;
    next = url.searchParams.get('url') ?? '';
  }
  return null;
}

function spotOf(rest: string, hash: string): Spot | null {
  const said = /^#(?:issuecomment-(\d{1,20})|discussion_r(\d{1,20})|r(\d{1,20})|pullrequestreview-(\d{1,20}))$/.exec(
    hash,
  );
  if (said?.[1]) return { kind: 'comment', id: said[1] };
  if (said?.[2] || said?.[3]) return { kind: 'line comment', id: (said[2] ?? said[3])! };
  if (said?.[4]) return { kind: 'review', id: said[4] };
  const file = /^#diff-([0-9a-f]{64})(?:([LR])(\d{1,9}))?(?:-[LR]\d{1,9})?$/.exec(hash);
  if (file)
    return {
      kind: 'file',
      id: file[1]!,
      line: file[3] ? Number(file[3]) : null,
      side: file[2] === 'L' ? 'LEFT' : 'RIGHT',
    };
  const commit = /^(?:commits|changes)\/([0-9a-f]{7,40})\/?$/.exec(rest);
  return commit ? { kind: 'commit', id: commit[1]! } : null;
}

/** The PR behind one address, straight from GitHub or wrapped by Outlook. Everything else in it is dropped. */
export function fromAddress(text: string): Address | null {
  const url = unwrap(text.trim());
  if (url?.hostname !== 'github.com') return null;
  const m = PAGE.exec(url.pathname);
  return m && { owner: m[1]!, repo: m[2]!, number: Number(m[3]), spot: spotOf(m[4] ?? '', url.hash) };
}

const FRAGMENT = { comment: '#issuecomment-', 'line comment': '#discussion_r', review: '#pullrequestreview-' };
/** The short GitHub address, without Outlook, mail tokens or anything else about the reader. */
export function toAddress({ owner, repo, number, spot }: Address): string {
  const pr = `https://github.com/${owner}/${repo}/pull/${number}`;
  if (!spot) return pr;
  if (spot.kind === 'commit') return `${pr}/commits/${spot.id}`;
  if (spot.kind !== 'file') return pr + FRAGMENT[spot.kind] + spot.id;
  const line = spot.line === null ? '' : `${spot.side === 'LEFT' ? 'L' : 'R'}${spot.line}`;
  return `${pr}/files#diff-${spot.id}${line}`;
}

/** Every PR in what was pasted, once each. `html` finds a link that sits behind words. */
export function pasted(text: string, html = ''): Address[] {
  const found = new Map<string, Address>();
  for (const [link] of `${text} ${html}`.matchAll(LINK)) {
    // A full stop after a link belongs to the sentence.
    const at = fromAddress(link.replace(/[.,;:!?]+$/, ''));
    if (!at) continue;
    const key = toAddress({ ...at, spot: null }).toLowerCase();
    // A mail links to the PR and to the comment it is about. The comment says more.
    if (!found.get(key)?.spot) found.set(key, at);
  }
  return [...found.values()];
}

/** For a paste into a comment: PR links that Outlook wrapped become short ones. All else stays as it is. */
export const tidied = (text: string) =>
  text.replace(LINK, (link) => {
    if (!isWrapped(link)) return link;
    const end = /[.,;:!?]+$/.exec(link)?.[0] ?? '';
    const at = fromAddress(end ? link.slice(0, -end.length) : link);
    return at ? toAddress(at) + end : link;
  });

/** Outlook's own address holds the reader's email address, so it must not go anywhere, also not into a search. */
export const isWrapped = (text: string) => text.toLowerCase().includes(WRAPPED);
