import type { Seen } from '../api';
import type { Pr } from '../model';
import { toLines } from '../patch';

/** What a plugin gets: the PR in its simplest form. It holds no address, no token and no way back into Sift. */
export function seenOf(pr: Pr): Seen {
  return {
    id: pr.n,
    repo: pr.key.split('#')[0]!,
    title: pr.title,
    by: pr.author,
    risk: pr.risk,
    files: (pr.files ?? []).map((f) => {
      const lines = toLines(f.patch ?? '');
      const of = (type: '+' | '-') => lines.flatMap((l) => ('type' in l && l.type === type ? [l.text] : []));
      return { path: f.path, added: of('+'), removed: of('-') };
    }),
  };
}
/** Files that changed, but whose lines GitHub left out. A plugin cannot know that it missed them. */
export const unseen = (pr: Pr) => (pr.files ?? []).filter((f) => !f.patch && f.add + f.del > 0).length;
