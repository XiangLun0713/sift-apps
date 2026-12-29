import { heaviest, NEAR, nearLine, sameLine } from './lineup';
import type { Changed, Source } from './read';
import { content } from './words';

/** This many lines that say something have to move together, or it may be chance. */
const LEAST = 3;
/** Lines this close to each other moved as one piece. */
const CLOSE = 4;
/** Every round finds at least one piece. A strange diff must not go on for ever. */
const ROUNDS = 20;

const says = (l: Changed) => (l.size ??= Math.min(20, content(l.key))) >= 8;
const free = (lines: Changed[]) => lines.filter((l) => !l.mate);
const pair = (a: Changed, b: Changed) => {
  Object.assign(a, { mate: b, moved: true });
  Object.assign(b, { mate: a, moved: true });
};

/** Pairs that stand close to each other on both sides. */
function runsOf(pairs: [Changed, Changed][]) {
  const runs: [Changed, Changed][][] = [];
  for (const p of pairs) {
    const last = runs.at(-1)?.at(-1);
    if (last && p[0].line.old - last[0].line.old <= CLOSE && p[1].line.new - last[1].line.new <= CLOSE)
      runs.at(-1)!.push(p);
    else runs.push([p]);
  }
  return runs;
}

/** Finds the pieces that went to another place, in the same file or in another one. */
export function findMoves(files: Source[]) {
  const olds = files.map((f) => f.blocks.flatMap((b) => b.olds));
  const news = files.map((f) => f.blocks.flatMap((b) => b.news));
  for (let round = 0; round < ROUNDS; round++) {
    const where = new Map<string, Set<number>>();
    news.forEach((all, i) => {
      for (const l of free(all)) if (says(l)) where.set(l.key, (where.get(l.key) ?? new Set()).add(i));
    });
    const shared = new Map<string, { from: number; to: number; n: number }>();
    olds.forEach((all, from) => {
      for (const l of free(all)) {
        if (!says(l)) continue;
        for (const to of where.get(l.key) ?? []) {
          const s = shared.get(`${from} ${to}`) ?? { from, to, n: 0 };
          s.n++;
          shared.set(`${from} ${to}`, s);
        }
      }
    });
    let any = false;
    for (const { from, to } of [...shared.values()].filter((s) => s.n >= LEAST).sort((a, b) => b.n - a.n)) {
      const runs = runsOf(heaviest(free(olds[from]!), free(news[to]!), sameLine) ?? []);
      if (!runs.some((r) => r.filter(([l]) => says(l)).length >= LEAST)) continue;
      for (const r of runs) {
        // Next to a piece that moved, one whole line is enough. A bracket on its own never is.
        if (!r.some(([l]) => says(l))) continue;
        any = true;
        for (const [i, [a, b]] of r.entries()) {
          pair(a, b);
          const before = r[i - 1];
          if (!before) continue;
          const between = (all: Changed[], n: (l: Changed) => number, x: Changed, y: Changed) =>
            free(all).filter((l) => n(l) > n(x) && n(l) < n(y));
          const lost = between(olds[from]!, (l) => l.line.old, before[0], a);
          const come = between(news[to]!, (l) => l.line.new, before[1], b);
          for (const [x, y] of heaviest(lost, come, nearLine, NEAR) ?? []) pair(x, y);
        }
      }
    }
    if (!any) return;
  }
}
