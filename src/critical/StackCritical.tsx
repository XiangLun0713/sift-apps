import { useCallback, useState } from 'react';
import { api, type StackLayer } from '../api';
import { File, NONE } from '../diff/File';
import { type ChangedFile, keyOf, type RawPr } from '../model';
import type { RiskRules } from '../risk';
import { type Level, LEVELS } from './plan';
import { judge, usePlans } from './useCritical';
import type { First, Opened } from './useFirst';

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

type Props = { layers: StackLayer[]; files: Files; first: First; rules: RiskRules; onGo(key: string): void };
/** Each PR of a stack with its own critical code, one after the other, because each of them can merge alone. */
export const StackCritical = ({ layers, onGo, ...rest }: Props) =>
  layers.map(({ pr }, n) => (
    <section key={keyOf(pr)}>
      <button type="button" className="stacklayer" title={`Go to #${pr.number}`} onClick={() => onGo(keyOf(pr))}>
        <b>#{pr.number}</b> {pr.title}
      </button>
      <Layer pr={pr} from={n * 1000} {...rest} />
    </section>
  ));

const never = () => {};
const OPEN: Opened = { level: 'all', rows: {} };
/** `from` keeps the names of its files on the page apart from those of the other PRs. */
function Layer({ pr, from, files, first, rules }: Omit<Props, 'layers' | 'onGo'> & { pr: RawPr; from: number }) {
  const toPlans = usePlans();
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const all = files(pr);
  const plans = toPlans(keyOf(pr), judge(all, rules), all, first.covers(all) ? first.of(pr) : OPEN);
  const { open } = first;
  const onOpen = useCallback((path: string, rows: number[]) => open(pr, path, rows), [open, pr]);
  const read = useCallback((path: string) => api.fileText(pr, path), [pr]);
  const onFold = useCallback((path: string) => setShut((o) => ({ ...o, [path]: !o[path] })), []);
  return all.map((f, i) => (
    <File
      key={`${pr.headRefOid}|${f.path}`}
      {...NONE}
      file={f}
      index={from + i}
      shut={!f.patch || !!shut[f.path]}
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
}
