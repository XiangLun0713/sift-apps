import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { api, type StackLayer } from '../api';
import { File, NONE, type Spot } from '../diff/File';
import { type ChangedFile, keyOf, type RawPr } from '../model';
import type { RiskRules } from '../risk';
import { type More, type Note, type Side, TalkContext, useTalk } from '../talk';
import { type Level, LEVELS } from './plan';
import { judge, usePlans } from './useCritical';
import type { First, Opened } from './useFirst';

/** How far apart the numbers of the files of two PRs are, so that no two on the page are the same. GitHub gives 3000 files at most. */
export const APART = 10_000;

type Files = (pr: RawPr) => ChangedFile[];
/** The choice above a whole stack: the least open of its PRs, because each keeps its own. */
export const stackLevel = (first: First, layers: StackLayer[]): Level =>
  LEVELS[Math.min(...layers.map((l) => LEVELS.indexOf(first.of(l.pr).level)))] ?? 'critical';
/** Whether the stack is large enough to say anything about it, all its PRs together. */
export const stackCovers = (first: First, layers: StackLayer[], files: Files) =>
  first.covers(layers.flatMap((l) => files(l.pr)));
export function stackCounts(first: First, layers: StackLayer[], files: Files, rules: RiskRules): Record<Level, number> {
  const all = layers.map((l) => {
    const { counts } = judge(files(l.pr), rules);
    // A small PR is open as a whole here too.
    return first.covers(files(l.pr)) ? counts : { critical: counts.all, code: counts.all, all: counts.all };
  });
  const sum = (level: Level) => all.reduce((n, c) => n + c[level], 0);
  return { critical: sum('critical'), code: sum('code'), all: sum('all') };
}

/** Your comments, by the PR they go to. */
type Notes = {
  of(layer: number): Note[];
  addIn(layer: number, path: string, line: number, side: Side, more?: More): void;
};
type Props = {
  layers: StackLayer[];
  files: Files;
  first: First;
  rules: RiskRules;
  notes: Notes;
  /** A comment that has no line here, with the PR it goes to. */
  aside(id: string, layer: number): ReactNode;
  onGo(key: string): void;
};
/** Each PR of a stack with its own critical code, one after the other, because each of them can merge alone. */
export const StackCritical = ({ layers, onGo, ...rest }: Props) =>
  layers.map(({ pr }, n) => (
    <section key={keyOf(pr)}>
      <button type="button" className="stacklayer" title={`Go to #${pr.number}`} onClick={() => onGo(keyOf(pr))}>
        <b>#{pr.number}</b> {pr.title}
      </button>
      <Layer pr={pr} layer={n} {...rest} />
    </section>
  ));

const never = () => {};
const OPEN: Opened = { level: 'all', rows: {} };
function Layer({
  pr,
  layer,
  files,
  first,
  rules,
  notes,
  aside,
}: Omit<Props, 'layers' | 'onGo'> & { pr: RawPr; layer: number }) {
  const talk = useTalk();
  const toPlans = usePlans();
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const all = files(pr);
  const mine = notes.of(layer);
  const key = JSON.stringify(
    mine.flatMap(({ id, path, start, line, side }) => (path ? [{ id, path, start, line, side }] : [])),
  );
  // The words of a comment do not move it, so the files are not drawn again for each letter.
  const spots = useMemo<Spot[]>(() => JSON.parse(key), [key]);
  const under = useMemo(() => Map.groupBy(spots, (s) => s.path), [spots]);
  const plans = toPlans(keyOf(pr), judge(all, rules), all, first.covers(all) ? first.of(pr) : OPEN, { spots });
  const { open } = first;
  const onOpen = useCallback((path: string, rows: number[]) => open(pr, path, rows), [open, pr]);
  const read = useCallback((path: string) => api.fileText(pr, path), [pr]);
  // One without text has only its head, until you say something about it.
  const isShut = (f: ChangedFile) => shut[f.path] ?? (!f.patch && !under.has(f.path));
  const closed = all.filter(isShut).map((f) => f.path);
  const closedKey = closed.join('\n');
  const onFold = useCallback(
    (path: string) => setShut((o) => ({ ...o, [path]: !closedKey.split('\n').includes(path) })),
    [closedKey],
  );
  const add = (path: string | null, line: number, side: Side, more?: More) => {
    if (!path) return;
    setShut((o) => ({ ...o, [path]: false }));
    notes.addIn(layer, path, line, side, more);
  };
  const lost = mine.filter((n) => !all.some((f) => f.path === n.path));
  const code = all.map((f, i) => (
    <File
      key={`${pr.headRefOid}|${f.path}`}
      {...NONE}
      file={f}
      spots={under.get(f.path) ?? NONE.spots}
      index={layer * APART + i}
      shut={isShut(f)}
      viewed={null}
      unread={false}
      only={false}
      steps={undefined}
      aids={null}
      cursor={null}
      read={read}
      onFold={onFold}
      onViewed={never}
      plan={plans.get(f.path)}
      onOpen={onOpen}
    />
  ));
  return (
    <TalkContext value={{ ...talk, add }}>
      {lost.map((n) => aside(n.id, layer))}
      {code}
    </TalkContext>
  );
}
