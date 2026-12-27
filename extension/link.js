const SAID = [
  [/^#issuecomment-(\d{1,20})$/, 'comment'],
  [/^#(?:discussion_)?r(\d{1,20})$/, 'line-comment'],
  [/^#pullrequestreview-(\d{1,20})$/, 'review'],
];

/** The end of a Sift link: the comment, file or commit that the page is open at. */
function place(rest, hash) {
  for (const [find, kind] of SAID) {
    const id = find.exec(hash)?.[1];
    if (id) return `/${kind}/${id}`;
  }
  const file = /^#diff-([0-9a-f]{64})([LR]\d{1,9})?(?:-[LR]\d{1,9})?$/.exec(hash);
  if (file) return `/file/${file[1]}${file[2] ? `/${file[2]}` : ''}`;
  const commit = /^\/(?:commits|changes)\/([0-9a-f]{7,40})\/?$/.exec(rest);
  return commit ? `/commit/${commit[1]}` : '';
}

/** The Sift link for a pull request page, or null for any other address. */
export function link(address) {
  const url = URL.canParse(address) ? new URL(address) : null;
  const m =
    url?.origin === 'https://github.com' &&
    !url.username &&
    url.pathname.match(/^\/([\w-][\w.-]{0,99})\/([\w-][\w.-]{0,99})\/pull\/([1-9]\d{0,9})(\/.*)?$/);
  return m ? `sift://pr/${m[1]}/${m[2]}/${m[3]}${place(m[4] ?? '', url.hash)}` : null;
}

/** Sift takes no more than this at once. */
export const MOST = 50;

/** One Sift link for all the PRs in these addresses, once each, and the addresses it is about. */
export function links(addresses) {
  const found = new Map();
  for (const address of addresses) {
    const end = link(address)?.slice('sift://pr/'.length);
    if (!end) continue;
    const key = end.split('/', 3).join('/').toLowerCase();
    // Two tabs of one PR: the one that is open at a comment or a file says more.
    if (!found.has(key) || found.get(key).split('/').length === 3) found.set(key, end);
  }
  const all = [...found].slice(0, MOST);
  const taken = new Set(all.map(([key]) => key));
  return {
    count: all.length,
    left: found.size - all.length,
    to: all.length ? `sift://prs/${all.map(([, end]) => end).join('+')}` : null,
    has: (address) => {
      const end = link(address)?.slice('sift://pr/'.length);
      return !!end && taken.has(end.split('/', 3).join('/').toLowerCase());
    },
  };
}
