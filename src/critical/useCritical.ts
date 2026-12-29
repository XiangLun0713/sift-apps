import { useCallback, useMemo, useRef } from 'react';
import type { Pane } from '../app/usePane';
import type { Reading } from '../app/useReading';
import type { Review } from '../app/useReview';
import type { Rows } from '../app/useRows';
import { num } from '../bits';
import { type Config, rulesOf } from '../config';
import type { Spot } from '../diff/File';
import type { ChangedFile, RawPr } from '../model';
import { lay } from '../quiet/lay';
import type { Stop } from '../reading';
import type { RiskRules } from '../risk';
import type { Since } from '../since';
import { type Critical, critical } from './critical';
import { countsOf, type Fresh, type Kept, type Level, LEVELS, piecesBy, type Plan, planOf, totals } from './plan';
import type { First, Opened } from './useFirst';

type Judged = { rules: string; said: Critical; by: ReturnType<typeof piecesBy>; counts: Record<Level, number> };
const known = new WeakMap<ChangedFile[], Judged>();
/** The rule reads a version of the code once. */
export function judge(files: ChangedFile[], rules: RiskRules): Judged {
  const key = JSON.stringify(rules);
  const old = known.get(files);
  if (old?.rules === key) return old;
  // The rows have to be the ones that the diff draws.
  lay(files);
  const said = critical(files, rules);
  const now = { rules: key, said, by: piecesBy(said), counts: countsOf(files, said) };
  known.set(files, now);
  return now;
}

type Thread = RawPr['reviewThreads']['nodes'][number];
/** The lines of a file that someone wrote on or asks about, as text, so that the same ones are known again. */
const keptIn = (path: string, stops: Stop[], threads: Thread[], spots: Spot[]) => {
  const right = [
    ...stops.filter((s) => s.path === path).map((s): [number, number] => [s.line, s.line + Math.max(1, s.lines)]),
    ...threads.flatMap((t): [number, number][] => (t.path === path && t.line ? [[t.line, t.line + 1]] : [])),
    ...spots.flatMap((s): [number, number][] => (s.path === path && s.side === 'RIGHT' ? [[s.line, s.line + 1]] : [])),
  ];
  const left = spots.filter((s) => s.path === path && s.side === 'LEFT').map((s) => s.line);
  return right.length || left.length ? JSON.stringify({ right, left }) : '';
};
function toKept(text: string): Kept | undefined {
  if (!text) return undefined;
  const { right, left } = JSON.parse(text) as { right: [number, number][]; left: number[] };
  return { right: (n) => right.some(([a, b]) => n >= a && n < b), left: (n) => left.includes(n) };
}
const freshIn = (changes: Since | null, path: string): Fresh => {
  const steps = changes?.files.get(path);
  return steps === 'whole' || !steps ? steps : new Set(steps.filter((s) => s.line.type !== ' ').map((s) => s.line.at));
};

/** The plan of each file. One stays the same object while nothing about its file changes, so that it is not drawn again. */
export function usePlans() {
  const last = useRef(new Map<string, { of: unknown[]; plan: Plan }>());
  return (name: string, { by }: Judged, files: ChangedFile[], { level, rows }: Opened, more: More = {}) => {
    const { stops = [], threads = [], spots = [], changes = null } = more;
    return new Map(
      files.map((f) => {
        const kept = keptIn(f.path, stops, threads, spots);
        const of = [f, by, level, rows[f.path], kept, changes];
        const was = last.current.get(`${name} ${f.path}`);
        if (was?.of.every((x, i) => x === of[i])) return [f.path, was.plan];
        const plan = planOf(f, by.get(f.path) ?? [], {
          level,
          opened: rows[f.path],
          kept: toKept(kept),
          fresh: freshIn(changes, f.path),
        });
        last.current.set(`${name} ${f.path}`, { of, plan });
        return [f.path, plan];
      }),
    );
  };
}
type More = { stops?: Stop[]; threads?: Thread[]; spots?: Spot[]; changes?: Since | null };

export type CriticalState = ReturnType<typeof useCritical>;
/** The critical code of the PR you are on. It never touches the risk, and nothing here decides anything. */
export function useCritical(
  config: Config,
  first: First,
  { pr }: Rows,
  stops: Stop[],
  { spots }: Review,
  { since, changes, viewed, unfold, jump, canShorten, flipWhole }: Reading,
  { showCode, commit }: Pane,
) {
  const rules = useMemo(() => rulesOf(config), [config]);
  const toPlans = usePlans();
  const { files, raw } = pr ?? {};
  // What is new since your review is never closed, and the rest you have reviewed.
  const covers = !!files && !!raw && !since && first.covers(files);
  const judged = covers ? judge(files, rules) : null;
  const state = raw && first.of(raw);
  const plans =
    judged && state
      ? toPlans(pr!.key, judged, files!, state, { stops, threads: raw!.reviewThreads.nodes, spots, changes })
      : null;
  const open = [...(plans ?? [])].filter(([path]) => !viewed[`${pr!.key}|${path}`]);
  const { left, missing } = totals(open.map(([, p]) => p));
  const choose = (level: Level) => {
    if (raw) first.choose([raw], level);
  };
  const latest = useRef(raw);
  latest.current = raw;
  const { open: openRows } = first;
  return {
    on: first.on,
    setOn: first.setOn,
    first,
    rules,
    plans,
    level: state?.level ?? 'critical',
    counts: judged?.counts,
    choose,
    /** Never changes, because every file draws again for a new one. */
    onOpen: useCallback(
      (path: string, rows: number[]) => {
        if (latest.current) openRows(latest.current, path, rows);
      },
      [openRows],
    ),
    /** Further with the key: more code at each press, and then from the start. */
    next:
      covers &&
      !commit &&
      (() => {
        const to = LEVELS[LEVELS.indexOf(state!.level) + 1];
        choose(to ?? 'critical');
        if (!to && canShorten) flipWhole();
      }),
    /** Changed lines that you have not opened, and among them those that nobody can open here. */
    unopened: left + missing,
    missing,
    /** The files are still on their way, so nobody can say what is not opened. */
    waits: first.on && !!pr && !files,
    /** Opens all that is closed and goes to the first of it. The answer is what to say, or null when it opened nothing. */
    openAll: (): string | null => {
      const closed = open.filter(([, p]) => p.left);
      const [path, plan] = closed[0] ?? [];
      if (!path || !plan) return null;
      choose('all');
      showCode();
      for (const [p] of closed) unfold(p);
      jump(path, Math.max(Math.min(...plan.closed.keys()) - 0.0001, 0.00001));
      const rest = missing ? ` GitHub left out ${num(missing)} more.` : '';
      return `Here ${left === 1 ? 'is the line' : `are the ${num(left)} lines`} you had not opened.${rest} Read, then approve.`;
    },
  };
}
