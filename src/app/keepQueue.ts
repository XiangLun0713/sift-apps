import type { Queue } from '../api';
import { keyOf, type RawPr } from '../model';
import { keep, keepParts } from '../same';

/** The old queue with only what is news in it. A PR that nobody touched stays the object it was, so nothing about it is worked out or drawn again. */
export function keepQueue(old: Queue | undefined, next: Queue): Queue {
  const [was, now] = [old?.queue, next.queue];
  if (!old || !was || !now) return next;
  const known = new Map([...was.asked, ...was.mine, ...(was.agents ?? [])].map((r) => [keyOf(r), r]));
  const list = (before: RawPr[] = [], all: RawPr[] = []) =>
    keepParts(
      before,
      all.map((r) => keep(known.get(keyOf(r)), r)!),
    );
  const each = <T>(before: Record<string, T>, all: Record<string, T>) =>
    keepParts(before, Object.fromEntries(Object.entries(all).map(([k, v]) => [k, keep(before[k], v)!])));
  return keepParts(old, {
    by: next.by,
    queue: keepParts(was, {
      ...now,
      asked: list(was.asked, now.asked),
      mine: list(was.mine, now.mine),
      agents: list(was.agents, now.agents),
      failed: keep(was.failed, now.failed),
    }),
    briefs: each(old.briefs, next.briefs),
    checks: each(old.checks, next.checks),
  });
}
