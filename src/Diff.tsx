import { Fragment, memo, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { api, type Commit, type Extra, refOf } from './api';
import { age, Chevron, num } from './bits';
import { CHUNK, fillGaps, oldLine, opens, type Range } from './expand';
import { Faces } from './Faces';
import { excerpt } from './focus';
import { Key } from './Key';
import { mechanicalFile } from './mechanical';
import type { ChangedFile, Pr, RawPr } from './model';
import { type Line, toRows } from './patch';
import { QuestionPin } from './questions/QuestionPin';
import type { Stop } from './reading';
import { Code, CodeRow, indent } from './reading-aids/CodeRow';
import { dotsOf, type Guard } from './reading-aids/guard';
import { type LineAt, lineOf } from './reading-aids/rows';
import { kindOf } from './risk';
import { type Since, sinceRows } from './since';
import { NoteCard, ReplyBox, TalkContext, useTalk } from './talk';

type Thread = RawPr['reviewThreads']['nodes'][number];
const LABEL = { generated: 'Generated', test: 'Test', doc: 'Docs', code: '' };

function Suggested({ extra }: { extra: Extra }) {
  const { apply } = useTalk();
  const c = extra.change!;
  return (
    <div className="sugg">
      <div className="code">
        {c.text ? (
          c.text.split('\n').map((l, i) => (
            <div key={i} style={indent(l)}>
              <Code line={{ type: '+', text: l } as Line} plain={false} />
            </div>
          ))
        ) : (
          <div className="dim">Removes {c.from === c.to ? 'this line' : 'these lines'}</div>
        )}
      </div>
      <p>
        <span className="dim">In place of {c.from === c.to ? `line ${c.from}` : `lines ${c.from} to ${c.to}`}</span>
        {apply && (
          <button type="button" className="btn sm" onClick={() => apply(extra)}>
            Apply
          </button>
        )}
      </p>
    </div>
  );
}

function ThreadBox({ t }: { t: Thread }) {
  const { reply, replies, startReply, resolve, extras } = useTalk();
  const more = extras.filter((e) => e.thread === t.id);
  if (t.isResolved)
    return (
      <div className="pin thr done" id={t.id}>
        Resolved thread from {t.comments.nodes[0]?.author?.login ?? 'ghost'}
      </div>
    );
  return (
    <div className="pin thr" id={t.id} data-stop>
      {t.comments.nodes.map((c, i) => (
        <Fragment key={i}>
          <b>{c.author?.login ?? 'ghost'}</b>
          {more[i]?.change ? (
            <>
              {more[i].words && <p>{more[i].words}</p>}
              <Suggested extra={more[i]} />
            </>
          ) : (
            <p>{c.bodyText}</p>
          )}
          {more[i] && <Faces id={more[i].id} reactions={more[i].reactions} />}
        </Fragment>
      ))}
      {replies[t.id]?.map((r, i) => (
        <Fragment key={`r${i}`}>
          <b>You</b>
          <p>{r}</p>
        </Fragment>
      ))}
      {reply?.thread === t.id && !reply.inList ? (
        <ReplyBox />
      ) : (
        <div className="ra">
          <button type="button" className="rf" onClick={() => startReply(t.id)}>
            Reply
          </button>
          <button type="button" className="btn sm bare" onClick={() => resolve(t.id)}>
            Resolve
          </button>
        </div>
      )}
    </div>
  );
}

type GapProps = {
  gap: string;
  from?: number;
  to?: number | null;
  end?: boolean;
  busy: boolean;
  onOpen(way: 'up' | 'down' | 'all'): void;
};
function Gap({ gap, from, to, end, busy, onOpen }: GapProps) {
  if (from === undefined || to === undefined) return <div className="hr">{gap}</div>;
  const count = to === null ? null : to - from + 1;
  const few = count !== null && count <= CHUNK;
  return (
    <div className="hr gap">
      <span className="ex">
        {!few && from > 1 && (
          <button
            type="button"
            disabled={busy}
            title="Show more below the code above"
            aria-label="Show more lines down"
            onClick={() => onOpen('down')}
          >
            ↓
          </button>
        )}
        {!few && count !== null && !end && (
          <button
            type="button"
            disabled={busy}
            title="Show more above the code below"
            aria-label="Show more lines up"
            onClick={() => onOpen('up')}
          >
            ↑
          </button>
        )}
        {few && (
          <button
            type="button"
            disabled={busy}
            title="Show these lines"
            aria-label="Show these lines"
            onClick={() => onOpen('all')}
          >
            ↕
          </button>
        )}
      </span>
      {count !== null && (
        <button type="button" className="all" disabled={busy} onClick={() => onOpen('all')}>
          {few ? `${count} hidden ${count === 1 ? 'line' : 'lines'}` : `Show all ${count} hidden lines`}
        </button>
      )}
      <span>{gap === '…' ? '' : gap}</span>
    </div>
  );
}

export type Spot = { id: string; path: string; line: number; side: 'LEFT' | 'RIGHT' };

/** Picking a line and guarding it. Null in one commit, which is not what gets merged. */
export type Aids = {
  guards: Guard[];
  onLine(line: LineAt): void;
  onGuard(row: HTMLElement): void;
  /** The names this PR changes. Pressing one shows who else uses it. */
  names: Set<string>;
  onName(name: string): void;
};

type Steps = Exclude<ReturnType<Since['files']['get']>, 'whole' | undefined>;
type FileProps = {
  file: ChangedFile;
  index: number;
  shut: boolean /** Null where files cannot be marked. */;
  viewed: boolean | null;
  threads: Thread[];
  spots: Spot[];
  places: Stop[];
  unread: boolean;
  only: boolean;
  steps: Steps | undefined;
  aids: Aids | null;
  /** The line you are on, when it is in this file. */
  cursor: LineAt | null;
  read(path: string): Promise<string>;
  onFold(path: string): void;
  onViewed(path: string): void;
};
const File = memo(function File({
  file: f,
  index,
  shut,
  viewed,
  threads,
  spots,
  places,
  unread,
  only,
  steps,
  aids,
  cursor,
  read,
  onFold,
  onViewed,
}: FileProps) {
  const { canComment, add } = useTalk();
  const [text, setText] = useState<string[] | null>(null);
  const [opened, setOpened] = useState<Range[]>([]);
  const [reading, setReading] = useState<'busy' | 'failed' | ''>('');
  const open = async (from: number, to: number | null, way: 'up' | 'down' | 'all') => {
    setReading('busy');
    try {
      const lines = text ?? (await read(f.path)).replace(/\n$/, '').split('\n');
      setText(lines);
      setOpened((o) => [...o, opens(from, to ?? lines.length, way)]);
      setReading('');
    } catch {
      setReading('failed');
    }
  };
  const base = useMemo(() => {
    if (shut || !f.patch) return [];
    if (steps)
      return sinceRows(steps, [
        ...threads.filter((t) => !t.isResolved && t.line).map((t) => t.line!),
        ...spots.map((s) => s.line),
      ]);
    const all = toRows(f.patch);
    return only ? excerpt(all, places) : all;
  }, [f, shut, only, places, steps, threads, spots]);
  const rows = useMemo(() => {
    if (!f.patch || f.status === 'removed') return base;
    // Beside the version you reviewed, the old number of an opened line is not known.
    return fillGaps(base, {
      all: only && !steps ? toRows(f.patch) : undefined,
      text,
      opened,
      old: steps ? () => 0 : oldLine(f.patch),
      tail: f.status !== 'added' || only || !!steps,
    });
  }, [base, f, only, steps, text, opened]);
  const dots = useMemo(
    () => dotsOf(aids?.guards.filter((g) => g.path === f.path) ?? [], rows),
    [aids?.guards, f.path, rows],
  );
  const count = (type: Line['type'], all: number) =>
    num(steps ? steps.filter((s) => s.line.type === type).length : all);
  const plain = /\.(mdx?|json|ya?ml)$/.test(f.path);
  const cut = f.path.lastIndexOf('/') + 1;
  let inChange = false;
  return (
    <div className="f" id={`f${index}`}>
      <div className="fh">
        <button type="button" className="fold" aria-expanded={!shut} onClick={() => onFold(f.path)}>
          <Chevron />
          <span className="n">
            &lrm;<i>{f.path.slice(0, cut)}</i>
            {f.path.slice(cut)}
          </span>
        </button>
        <span className="k">
          {unread && <span className="unr">Not read by Claude</span>}
          {f.patch && !steps && kindOf(f.path) === 'code' && mechanicalFile(f) && (
            <span title={`This file cannot behave differently: ${mechanicalFile(f)}`}>Mechanical</span>
          )}
          {shut && !viewed && (
            <span>{f.patch ? LABEL[kindOf(f.path)] : f.add + f.del ? 'No text from GitHub' : 'No changed lines'}</span>
          )}
          <span className="plus">+{count('+', f.add)}</span>
          <span className="minus">−{count('-', f.del)}</span>
        </span>
        {viewed !== null && (
          <label className="vw">
            <input type="checkbox" checked={viewed} onChange={() => onViewed(f.path)} />
            Viewed
          </label>
        )}
      </div>
      {rows.length > 0 && (
        <div
          className={`code${canComment ? ' ask-line' : ''}`}
          onClick={(e) => {
            const on = e.target instanceof HTMLElement ? e.target : null;
            const row = on?.closest<HTMLElement>('.l2');
            if (row && on?.closest('.gd')) return aids?.onGuard(row);
            const cell = on?.closest<HTMLElement>('[data-line]');
            if (canComment && cell) return add(f.path, Number(cell.dataset.line), cell.dataset.side as Spot['side']);
            const name = on?.closest<HTMLElement>('.nm')?.textContent;
            if (name && aids && getSelection()?.isCollapsed) return aids.onName(name);
            // Marking words with the mouse ends in a click too.
            const line = row && getSelection()?.isCollapsed ? lineOf(row, f.path) : null;
            if (line) aids?.onLine(line);
          }}
        >
          {unread && kindOf(f.path) === 'code' && (
            <div className="pin why2 nor" id={`unread${index}`} data-stop>
              Claude has not read this file. Check it yourself.
            </div>
          )}
          {reading === 'failed' && <div className="hr minus">GitHub did not give this file. Try again.</div>}
          {rows.map((r, i) => {
            if ('gap' in r) {
              inChange = false;
              return (
                <Gap
                  key={`g${r.to ?? i}`}
                  {...r}
                  busy={reading === 'busy'}
                  onOpen={(way) => void open(r.from!, r.to!, way)}
                />
              );
            }
            const spot = r.right ? r.right.new : `o${r.left!.old || `-${i}`}`;
            const changed = r.left?.type === '-' || r.right?.type === '+';
            const starts = changed && !inChange;
            inChange = changed;
            const here = r.right && threads.filter((t) => t.line === r.right!.new);
            const stops = places.filter((x) => x.line === r.right?.new);
            const inPlace = r.right && places.some((x) => r.right!.new >= x.line && r.right!.new < x.line + x.lines);
            const mine = spots.filter((s) =>
              s.side === 'LEFT' ? !steps && s.line === r.left?.old : s.line === r.right?.new,
            );
            return (
              <Fragment key={spot}>
                {stops.map((x) => (
                  <QuestionPin key={x.id} stop={x} />
                ))}
                <CodeRow
                  row={r}
                  id={starts ? `h${index}-${spot}` : undefined}
                  className={`l2${starts ? ' hs' : ''}${inPlace ? ' r' : ''}`}
                  plain={plain}
                  fixedLeft={!!steps || !!r.extra}
                  guard={(r.right && dots.get(`n${r.right.new}`)) ?? (r.left && dots.get(`o${r.left.old}`))}
                  gone={r.left?.type === '-' && dots.has(`o${r.left.old}`)}
                  on={!!cursor && cursor.n === (cursor.side === 'new' ? r.right?.new : r.right ? 0 : r.left?.old)}
                  names={plain ? undefined : aids?.names}
                  canGuard={!!aids}
                />
                {here?.map((t) => (
                  <ThreadBox key={t.id} t={t} />
                ))}
                {mine.map((s) => (
                  <NoteCard key={s.id} id={s.id} />
                ))}
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
});

const stepsOf = (since: Since | null, path: string) => {
  const s = since?.files.get(path);
  return s === 'whole' ? undefined : s;
};
const NONE: Thread[] = [];
const NO_SPOTS: Spot[] = [];
const NO_PLACES: Stop[] = [];
type Props = {
  pr: Pr;
  /** The questions and the places to read, which stand on their lines. */
  stops: Stop[];
  spots: Spot[];
  folds: Record<string, boolean>;
  viewed: Record<string, boolean>;
  position: string;
  onFold(path: string): void;
  onViewed(path: string): void;
  onHop(by: 1 | -1): void;
  only: boolean;
  since: Since | null;
  note: string;
  onWhole: (() => void) | null;
  whole: boolean;
  find: string;
  /** The chart of the whole diff, which shows where you are in it. */
  map: ReactNode;
  aids: Aids;
  cursor: LineAt | null;
};
export const isShut = (
  pr: Pr,
  f: ChangedFile,
  stops: Stop[],
  folds: Props['folds'],
  viewed: Props['viewed'],
  since: boolean,
  noted: boolean,
) => {
  const k = `${pr.key}|${f.path}`;
  if (k in folds) return folds[k]!;
  if (noted) return false;
  if (viewed[k] || !f.patch) return true;
  if (since) return kindOf(f.path) === 'generated';
  if (stops.some((x) => x.path === f.path)) return false;
  if (pr.raw.reviewThreads.nodes.some((t) => !t.isResolved && t.path === f.path)) return false;
  const kind = kindOf(f.path);
  return kind === 'generated' || (kind !== 'code' && pr.files!.some((x) => x.patch && kindOf(x.path) === 'code'));
};

export function Diff({
  pr,
  stops,
  spots,
  folds,
  viewed,
  position,
  onFold,
  onViewed,
  onHop,
  only,
  since,
  note,
  onWhole,
  whole,
  find,
  map,
  aids,
  cursor,
}: Props) {
  const threads = useMemo(() => Map.groupBy(pr.raw.reviewThreads.nodes, (t) => t.path), [pr.raw]);
  const placesBy = useMemo(() => Map.groupBy(stops, (x) => x.path), [stops]);
  const { raw } = pr;
  const read = useCallback((path: string) => api.fileText(raw, path), [raw.headRefOid]);
  const wanted = find.toLowerCase();
  const spotsBy = useMemo(() => Map.groupBy(spots, (s) => s.path), [spots]);
  if (!pr.files)
    return (
      <p className="mid" style={{ padding: 26 }}>
        Reading the files
      </p>
    );
  if (!pr.files.length)
    return (
      <p className="mid" style={{ padding: 26 }}>
        This PR has no changed files right now.
      </p>
    );
  const shown = pr.files
    .map((f, i) => [f, i] as const)
    .filter(([f]) =>
      since
        ? since.files.has(f.path) || spotsBy.has(f.path)
        : !only || placesBy.has(f.path) || pr.reading?.unread.some((u) => u.code && u.path === f.path),
    );
  const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;
  const flip = onWhole && (
    <button type="button" className="btn sm" onClick={onWhole}>
      {whole ? 'Show less' : 'Show the whole diff'} <Key id="whole" />
    </button>
  );
  const seen = pr.files.filter((f) => viewed[`${pr.key}|${f.path}`]).length;
  return (
    <>
      <div className="dh">
        <b>{since ? 'Since your review' : only ? 'The parts to read' : 'Changes'}</b>
        <span>
          {shown.length < pr.files.length ? `${shown.length} of ${files(pr.files.length)}` : files(pr.files.length)}
        </span>
        {note && <span>{note}</span>}
        {seen > 0 && <span>{seen} viewed</span>}
        <span className="sp" />
        {flip}
        <span className="step">
          <button type="button" title="Previous" onClick={() => onHop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{position}</span>
          <button type="button" title="Next" onClick={() => onHop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      {!since && <div className="mapbar">{map}</div>}
      {since && !shown.length && !since.gone.length && (
        <p className="mid" style={{ padding: 26 }}>
          Nothing in this PR has changed since your review. The push only brought in work from other branches.
        </p>
      )}
      {shown.map(([f, i]) => (
        <File
          key={`${raw.headRefOid}|${f.path}`}
          read={read}
          file={f}
          index={i}
          shut={
            isShut(pr, f, stops, folds, viewed, !!since, spotsBy.has(f.path)) &&
            !(wanted && f.patch?.toLowerCase().includes(wanted))
          }
          viewed={!!viewed[`${pr.key}|${f.path}`]}
          threads={threads.get(f.path) ?? NONE}
          spots={spotsBy.get(f.path) ?? NO_SPOTS}
          places={placesBy.get(f.path) ?? NO_PLACES}
          unread={!!pr.reading?.unread.some((u) => u.path === f.path)}
          only={only && placesBy.has(f.path)}
          steps={stepsOf(since, f.path)}
          aids={aids}
          cursor={cursor?.path === f.path ? cursor : null}
          onFold={onFold}
          onViewed={onViewed}
        />
      ))}
      {since && since.gone.length > 0 && (
        <p className="mid gone">No longer changed by this PR: {since.gone.join(', ')}</p>
      )}
      {(!since || shown.length > 0 || since.gone.length > 0) && (
        <div className="end">
          <span>
            {since
              ? 'That is all that changed since your review.'
              : only
                ? 'That is all Claude picked out.'
                : 'End of the diff'}
          </span>
          {!whole && flip}
        </div>
      )}
    </>
  );
}

const made = new Map<string, ChangedFile[]>();
const never = () => {};
type CommitProps = {
  pr: Pr;
  commit: Commit;
  position: string;
  find: string;
  onHop(by: 1 | -1): void;
  onStep: (by: 1 | -1) => void;
  onReady(): void;
  onClose(): void;
};
/** What one commit changed. Comments belong to the PR's own diff, so there are none here. */
export function CommitView({ pr, commit, position, find, onHop, onStep, onReady, onClose }: CommitProps) {
  const { oid } = commit;
  const [, draw] = useState(0);
  const [error, setError] = useState('');
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const talk = useTalk();
  const quiet = useMemo(() => ({ ...talk, canComment: false }), [talk]);
  useEffect(() => {
    if (made.has(oid)) return onReady();
    let live = true;
    api.commitFiles(refOf(pr.raw), oid).then(
      (f) => {
        made.set(oid, f);
        if (live) {
          draw((n) => n + 1);
          onReady();
        }
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [oid]);
  const files = made.get(oid);
  const read = useCallback((path: string) => api.fileText({ ...pr.raw, headRefOid: oid }, path), [oid]);
  const wanted = find.toLowerCase();
  const shut = (f: ChangedFile) =>
    (f.path in folds ? folds[f.path]! : !f.patch || kindOf(f.path) === 'generated') &&
    !(wanted && f.patch?.toLowerCase().includes(wanted));
  return (
    <TalkContext value={quiet}>
      <div className="dh">
        <b>
          Commit <span className="mono">{oid.slice(0, 7)}</span>
        </b>
        {files && (
          <span>
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
        )}
        <span className="sp" />
        <button type="button" className="btn sm bare" onClick={() => onStep(-1)}>
          Older
        </button>
        <button type="button" className="btn sm bare" onClick={() => onStep(1)}>
          Newer
        </button>
        <span className="step">
          <button type="button" title="Previous" onClick={() => onHop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{position}</span>
          <button type="button" title="Next" onClick={() => onHop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
        <button type="button" className="btn sm bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </div>
      <div className="about">
        <b>{commit.title}</b>
        <p className="dim">
          {commit.who} · {age(commit.at)}
          {age(commit.at) === 'today' ? '' : ' ago'}
          {commit.merge ? ' · brings in another branch' : ''}
        </p>
        {commit.body && <pre>{commit.body}</pre>}
      </div>
      {error && (
        <p className="mid" style={{ padding: 26 }}>
          {error}
        </p>
      )}
      {!files && !error && (
        <p className="mid" style={{ padding: 26 }}>
          Getting the commit
        </p>
      )}
      {files && !files.length && (
        <p className="mid" style={{ padding: 26 }}>
          This commit changed no files.
        </p>
      )}
      {files?.map((f, i) => (
        <File
          key={`${oid}|${f.path}`}
          read={read}
          file={f}
          index={i}
          shut={shut(f)}
          viewed={null}
          threads={NONE}
          spots={NO_SPOTS}
          places={NO_PLACES}
          unread={false}
          only={false}
          steps={undefined}
          aids={null}
          cursor={null}
          onFold={(path) => setFolds((o) => ({ ...o, [path]: !shut(f) }))}
          onViewed={never}
        />
      ))}
      {files && (
        <div className="end">
          <span>End of the commit</span>
        </div>
      )}
    </TalkContext>
  );
}
