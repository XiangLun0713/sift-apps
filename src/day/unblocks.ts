import type { Item } from '../groups';
import { link, type Pr } from '../model';

/** How many open PRs cannot merge before each item does: the rest of its own stack, and PRs of yours that sit on it. */
export function unblocks(items: Item[], mine: Pr[]): Record<string, number> {
  const itemOf = new Map(items.flatMap((i) => i.prs.map((p) => [p.key, i.id] as const)));
  const parents = new Map(link([...items.flatMap((i) => i.prs), ...mine]).map((p) => [p.key, p.parent]));
  const out = Object.fromEntries(items.map((i) => [i.id, i.prs.length - 1]));
  for (const p of mine) {
    const seen = new Set<string>();
    let up = parents.get(p.key);
    while (up && !itemOf.has(up) && !seen.has(up)) {
      seen.add(up);
      up = parents.get(up);
    }
    const id = up && itemOf.get(up);
    if (id) out[id]!++;
  }
  return out;
}
