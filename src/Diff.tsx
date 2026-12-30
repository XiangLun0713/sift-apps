import { type ReactNode, useCallback, useMemo } from 'react';
import { by } from './ai/services';
import { api } from './api';
import type { Scroll } from './app/useScroll';
import { Levels } from './critical/Levels';
import type { CriticalState } from './critical/useCritical';
import { type Aids, File, NONE, type Spot } from './diff/File';
import { FoldAll } from './fold-all/FoldAll';
import { Key } from './Key';
import type { ChangedFile, Pr } from './model';
import { useMarks } from './plugins/live';
import { lay } from './quiet/lay';
import { Louder } from './quiet/Louder';
import { orderOf } from './quiet/order';
import type { Stop } from './reading';
import type { LineAt } from './reading-aids/rows';
import { kindOf } from './risk';
import type { Since } from './since';
import { Waits } from './Waits';
import { isWhole } from './whole-file/whole';

const stepsOf = (since: Since | null, path: string) => {
  const s = since?.files.get(path);
  return s === 'whole' ? undefined : s;
};
type Props = {
  pr: Pr;
  /** Why its files could not be read. */
  failed: string | undefined;
  /** The questions and the places to read, which stand on their lines. */
  stops: Stop[];
  spots: Spot[];
  folds: Record<string, boolean>;
  viewed: Record<string, boolean>;
  /** Null where something else says it. */
  position: ReactNode;
  onFold(path: string): void;
  onFoldAll(paths: string[], shut: boolean): void;
  scroll: Scroll;
  onViewed(path: string): void;
  onHop(by: 1 | -1): void;
  /** Only the files and lines that Claude picked out. */
  only: boolean;
  /** The one place to show, in the focus mode of the beta: a few lines around it, or its whole file when it names no line. */
  alone: { path: string; stop?: Stop } | null;
  since: Since | null;
  note: string;
  onWhole: (() => void) | null;
  whole: boolean;
  find: string;
  /** The chart of the whole diff, which shows where you are in it. */
  map: ReactNode;
  aids: Aids;
  cursor: LineAt | null;
  /** What opens the critical code first. Its plans are null where everything shows as always. */
  first: Pick<CriticalState, 'plans' | 'level' | 'counts' | 'choose' | 'onOpen'>;
};
export const isShut = (
  pr: Pr,
  f: ChangedFile,
  stops: Stop[],
  folds: Props['folds'],
  viewed: Props['viewed'],
  since: boolean,
  noted: boolean,
  /** The rule says what is open in each file, so no file is folded for its kind. */
  ruled: boolean,
) => {
  const k = `${pr.key}|${f.path}`;
  if (k in folds) return folds[k]!;
  if (noted) return false;
  if (viewed[k]) return true;
  if (!f.patch) return !pr.raw.reviewThreads.nodes.some((t) => !t.isResolved && isWhole(t) && t.path === f.path);
  if (ruled) return false;
  if (since) return kindOf(f.path) === 'generated';
  if (stops.some((x) => x.path === f.path)) return false;
  if (pr.raw.reviewThreads.nodes.some((t) => !t.isResolved && t.path === f.path)) return false;
  const kind = kindOf(f.path);
  // What everybody reads first is not put away behind the code.
  if (/(^|\/)readme\.\w+$/i.test(f.path)) return false;
  return kind === 'generated' || (kind !== 'code' && pr.files!.some((x) => x.patch && kindOf(x.path) === 'code'));
};

export function Diff({
  pr,
  failed,
  stops,
  spots,
  folds,
  viewed,
  position,
  onFold,
  onFoldAll,
  scroll,
  onViewed,
  onHop,
  only,
  alone,
  since,
  note,
  onWhole,
  whole,
  find,
  map,
  aids,
  cursor,
  first,
}: Props) {
  const threads = useMemo(() => Map.groupBy(pr.raw.reviewThreads.nodes, (t) => t.path), [pr.raw]);
  const placesBy = useMemo(() => Map.groupBy(stops, (x) => x.path), [stops]);
  const { raw } = pr;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the text depends on the commit alone, and a new function draws every file again
  const read = useCallback((path: string) => api.fileText(raw, path), [raw.headRefOid]);
  const at = alone?.stop;
  const lone = useMemo(() => (at ? [at] : NONE.places), [at]);
  const wanted = find.toLowerCase();
  const marks = useMarks(pr);
  const spotsBy = useMemo(() => Map.groupBy(spots, (s) => s.path), [spots]);
  const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;
  if (!pr.files)
    return (
      <>
        <div className="dh">
          <b>Changes</b>
          <span>{files(raw.changedFiles)}</span>
        </div>
        {failed ? (
          <p className="mid" style={{ padding: 26 }}>
            GitHub did not give the files of this PR. {failed}. Sift asks again with the next check.
          </p>
        ) : (
          <Waits says="Reading the files" shape="code" rows={Math.min(24, Math.max(4, pr.lines))} />
        )}
      </>
    );
  if (!pr.files.length)
    return (
      <p className="mid" style={{ padding: 26 }}>
        This PR has no changed files right now.
      </p>
    );
  lay(pr.files);
  const shown = orderOf(pr.files)
    .map((i) => [pr.files![i]!, i] as const)
    .filter(([f]) => {
      if (alone) return alone.path === f.path;
      if (since) return since.files.has(f.path) || spotsBy.has(f.path);
      return !only || placesBy.has(f.path) || pr.reading?.unread.some((u) => u.code && u.path === f.path);
    });
  const flip = onWhole && (
    <button type="button" className="btn sm flip" onClick={onWhole}>
      {whole ? 'Show less' : 'Show the whole diff'} {!first.plans && <Key id="whole" />}
    </button>
  );
  const seen = pr.files.filter((f) => viewed[`${pr.key}|${f.path}`]).length;
  const folded = (f: ChangedFile) => isShut(pr, f, stops, folds, viewed, !!since, spotsBy.has(f.path), !!first.plans);
  const drawn = shown.map(([f, i]) => (
    <File
      key={`${raw.headRefOid}|${f.path}`}
      read={read}
      file={f}
      index={i}
      shut={folded(f) && !(wanted && f.patch?.toLowerCase().includes(wanted))}
      viewed={!!viewed[`${pr.key}|${f.path}`]}
      threads={threads.get(f.path) ?? NONE.threads}
      spots={spotsBy.get(f.path) ?? NONE.spots}
      places={alone ? lone : (placesBy.get(f.path) ?? NONE.places)}
      unread={!!pr.reading?.unread.some((u) => u.path === f.path)}
      only={alone ? !!alone.stop : only && placesBy.has(f.path)}
      steps={alone ? undefined : stepsOf(since, f.path)}
      marks={marks.get(f.path)}
      aids={aids}
      cursor={cursor?.path === f.path ? cursor : null}
      onFold={onFold}
      onViewed={onViewed}
      plan={alone ? undefined : first.plans?.get(f.path)}
      onOpen={first.onOpen}
    />
  ));
  if (alone) return drawn;
  return (
    <>
      <div className="dh">
        <b>{since ? 'Since your review' : only ? 'The parts to read' : 'Changes'}</b>
        <span>
          {shown.length < pr.files.length ? `${shown.length} of ${files(pr.files.length)}` : files(pr.files.length)}
        </span>
        {note && <span>{note}</span>}
        {seen > 0 && <span>{seen} viewed</span>}
        {!since && <Louder files={pr.files} stops={stops} />}
        <span className="sp" />
        <FoldAll files={shown.map(([f]) => f)} isShut={folded} onAll={onFoldAll} scroll={scroll} />
        {flip}
        <span className="step">
          <button type="button" title="Previous" onClick={() => onHop(-1)}>
            <Key id="previousPlace" />
          </button>
          {position && <span className="pos">{position}</span>}
          <button type="button" title="Next" onClick={() => onHop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      {!since && <div className="mapbar">{map}</div>}
      {first.plans && first.counts && <Levels level={first.level} counts={first.counts} onChoose={first.choose} />}
      {since && !shown.length && !since.gone.length && (
        <p className="mid" style={{ padding: 26 }}>
          Nothing in this PR has changed since your review. The push only brought in work from other branches.
        </p>
      )}
      {drawn}
      {since && since.gone.length > 0 && (
        <p className="mid gone">No longer changed by this PR: {since.gone.join(', ')}</p>
      )}
      {(!since || shown.length > 0 || since.gone.length > 0) && (
        <div className="end">
          <span>
            {since
              ? 'That is all that changed since your review.'
              : only
                ? `That is all ${by('read')} picked out.`
                : 'End of the diff'}
          </span>
          {!whole && flip}
        </div>
      )}
    </>
  );
}
