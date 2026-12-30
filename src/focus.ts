import { ACTIVE, type Item, type Known, sortItems } from './groups';
import type { Pr } from './model';
import type { Row } from './patch';
import { weightOf } from './quiet/size';
import type { Stop } from './reading';

export type Focus = { set: string[]; at: number };
const BASE = { low: 0, medium: 1, high: 5 };
/** Lines a minute: those Claude picked out, the rest of the same PR, all when nothing was picked, and what only needs a glance. */
const PACE = { picked: 30, rest: 80, plain: 60, glance: 150 };

/**
 * A rough guess: more for riskier PRs, and more for each line to read. A quiet line, a document or a lockfile takes a
 * glance. Until the files are here, only the size is known.
 */
export function minutes(p: Pr): number {
  const { read, glance } = (p.files && weightOf(p.files)) ?? { read: p.lines, glance: 0 };
  const picked = Math.min(read, p.reading?.places.reduce((n, x) => n + x.lines, 0) ?? 0);
  const time = picked ? picked / PACE.picked + (read - picked) / PACE.rest : read / PACE.plain;
  return Math.max(1, Math.min(20, Math.round(time + glance / PACE.glance + BASE[p.risk ?? 'medium'])));
}

const waits = (p: Pr) => p.raw.isDraft || p.raw.mergeable === 'CONFLICTING' || p.ci === 'failing' || !!p.reading?.hold;

/** Fills the time, in the order given. A stack stops at the first PR that does not fit or is not ready. */
export function fill(items: Item[], time: number, done: Record<string, string>): string[] {
  const set: string[] = [];
  let left = time;
  for (const item of items) {
    for (const p of item.prs) {
      if (done[p.key]) continue;
      if (waits(p) || minutes(p) > left) break;
      set.push(p.key);
      left -= minutes(p);
    }
  }
  return set;
}
/** The same for focus mode, which goes in suggested order. */
export const plan = (items: Item[], time: number, done: Record<string, string>, known?: Known) =>
  fill(
    sortItems(
      items.filter((i) => ACTIVE.includes(i.group)),
      'suggested',
      known,
    ),
    time,
    done,
  );
/** What focus mode goes through where it starts at once: the PR you are on, those after it, and then those before it. */
export function fromHere(order: string[], here: string | undefined, done: Record<string, string>): string[] {
  const at = here ? order.indexOf(here) : 0;
  const rest = [...order.slice(at + 1), ...order.slice(0, Math.max(0, at))];
  const first = here ?? order[0];
  return [first, ...rest].filter((k) => k !== undefined).filter((k) => k === here || !done[k]);
}
/** Only what is in the set. A stack keeps the PRs below the last one in it, because that one sits on them. */
export const within = (items: Item[], set: string[]): Item[] =>
  items.flatMap((i) => {
    const prs = i.prs.slice(0, i.prs.findLastIndex((p) => set.includes(p.key)) + 1);
    return prs.length ? [{ ...i, prs }] : [];
  });

/** Only the rows around the places to read, with a gap where something was left out. */
export function excerpt<P extends Stop>(rows: Row[], places: P[]): Row[] {
  const out: Row[] = [];
  let line = 0;
  let cut = true;
  for (const r of rows) {
    if ('gap' in r) {
      cut = true;
      continue;
    }
    line = r.right?.new ?? line;
    if (!places.some((p) => line >= p.line - 3 && line < p.line + Math.max(4, Math.min(p.lines, 34)))) {
      cut = true;
      continue;
    }
    if (cut) out.push({ gap: '…' });
    cut = false;
    out.push(r);
  }
  return out;
}
