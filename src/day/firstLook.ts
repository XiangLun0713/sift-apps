import type { Item } from '../groups';
import type { Pr } from '../model';
import { DAY, isLookedAt, waits } from '../own/move';

/** Days without a look after which a PR comes first in its group. Until then the risk decides, and the row only says it. */
export const TOO_LONG = 3;
/** Since when a PR waits for the first person to look at it, once that is a day or more. */
export function unseenSince({ raw }: Pr, now: number, days = 1): number | undefined {
  if (raw.isDraft || raw.viewerLatestReview || isLookedAt(raw)) return undefined;
  const since = Math.min(...waits(raw).map((w) => w.since));
  return now - since >= days * DAY ? since : undefined;
}
/** The same for each item, by its lowest PR, because a stack is read from there. */
export const firstLooks = (items: Item[], now: number, days = 1): Record<string, number> =>
  Object.fromEntries(
    items.flatMap((i) => {
      const since = unseenSince(i.prs[0]!, now, days);
      return since === undefined ? [] : [[i.id, since] as const];
    }),
  );
