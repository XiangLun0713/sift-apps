import type { QueueState } from '../app/useQueue';
import { toItems } from '../groups';
import type { Pr } from '../model';

/** The PRs that sit on each other with this one, from the bottom up. None when it stands alone. */
export function stackOf({ items, mine }: Pick<QueueState, 'items' | 'mine'>, pr: Pr): Pr[] | undefined {
  const own = toItems(mine.flatMap((i) => i.prs));
  return [...items, ...own].find((i) => i.prs.length > 1 && i.prs.includes(pr))?.prs;
}
