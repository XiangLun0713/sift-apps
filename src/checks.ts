export type CheckState = 'failed' | 'waiting' | 'cancelled' | 'running' | 'passed' | 'skipped';
export type Check = {
  name: string;
  workflow: string;
  state: CheckState;
  required: boolean;
  job: number | null;
  run: number | null;
  started: string;
  ended: string;
  note: string;
  url: string;
};
export type Checks = { all: Check[]; older: number };
export type RawLog = {
  text: string;
  cut: boolean;
  steps: { name: string; failed: boolean; from: string | null; to: string | null }[];
};

export type Line = { n: number; text: string; kind: 'error' | 'warning' | 'command' | '' };
/** A folded part of the log, such as the settings of a step, or lines on their own. */
export type Block = { title: string | null; lines: Line[]; inStep: boolean };
export type Log = { blocks: Block[]; step: string; lines: number };

/** Puts the parts of a log in order and marks those of the step that failed. */
export function readLog({ text, steps }: RawLog): Log {
  const failed = steps.find((s) => s.failed);
  // GitHub gives a step's times in whole seconds, and the lines' in parts of a second.
  const from = failed?.from ? Date.parse(failed.from) : NaN;
  const to = failed?.to ? Date.parse(failed.to) + 999 : NaN;
  const blocks: Block[] = [];
  let group: Block | null = null;
  let at = NaN;
  const raw = text.replace(/\n$/, '').split('\n');
  raw.forEach((all, i) => {
    const time = /^(\d{4}-\d\d-\d\dT[\d:]+(?:\.\d+)?Z) ?/.exec(all);
    if (time) at = Date.parse(time[1]!.replace(/(\.\d{3})\d+/, '$1'));
    const said = time ? all.slice(time[0].length) : all;
    const mark = /^##\[([\w-]+)[^\]]*\](.*)$/s.exec(said);
    const inStep = at >= from && at <= to;
    if (mark?.[1] === 'endgroup') {
      group = null;
      return;
    }
    if (mark?.[1] === 'start-action' || mark?.[1] === 'end-action') return;
    if (mark?.[1] === 'group') {
      group = { title: mark[2]!, lines: [], inStep };
      blocks.push(group);
      return;
    }
    const kind = mark?.[1] === 'error' || mark?.[1] === 'warning' || mark?.[1] === 'command' ? mark[1] : '';
    const line: Line = { n: i + 1, text: mark && kind ? mark[2]! : said, kind };
    // An error is never hidden in a folded part.
    if (kind === 'error') group = null;
    if (group) {
      group.lines.push(line);
      return;
    }
    const last = blocks.at(-1);
    if (last && last.title === null && last.inStep === inStep) last.lines.push(line);
    else blocks.push({ title: null, lines: [line], inStep });
  });
  return { blocks, step: blocks.some((b) => b.inStep) ? failed!.name : '', lines: raw.length };
}

const EXIT = /^Process completed with exit code/;
/** Where to start reading. "Exit code 1" says nothing itself, so the reason is just above it. */
export function firstError(blocks: Block[]): { n: number; above: boolean } | null {
  const errors = blocks.flatMap((b) => b.lines).filter((l) => l.kind === 'error');
  const real = errors.find((l) => !EXIT.test(l.text));
  const exit = errors.find((l) => EXIT.test(l.text));
  if (real && (!exit || real.n < exit.n)) return { n: real.n, above: false };
  return exit ? { n: exit.n, above: true } : null;
}

const NAMES: [CheckState, string][] = [
  ['failed', 'failed'],
  ['waiting', 'waiting for approval'],
  ['cancelled', 'cancelled'],
  ['running', 'running'],
  ['passed', 'passed'],
  ['skipped', 'skipped'],
];
export const tally = (all: Check[]) =>
  NAMES.flatMap(([s, name]) => {
    const n = all.filter((c) => c.state === s).length;
    return n ? [`${n} ${name}`] : [];
  }).join(' · ');

/** The parts of the bar, from what is done to what is not. Skipped checks say nothing, so they come last. */
export const parts = (all: Check[]) =>
  (['passed', 'running', 'waiting', 'cancelled', 'failed', 'skipped'] as const)
    .map((state) => ({ state, count: all.filter((c) => c.state === state).length }))
    .filter((p) => p.count);

export function lasted(c: Check): string {
  if (!c.started || !c.ended) return '';
  const s = Math.round((Date.parse(c.ended) - Date.parse(c.started)) / 1000);
  return s < 0
    ? ''
    : s < 60
      ? `${s}s`
      : s < 3600
        ? `${Math.round(s / 60)} min`
        : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
}
