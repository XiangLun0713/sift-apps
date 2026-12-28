import { Fragment, memo, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chevron, num } from '../bits';
import { type Plan, sayClosed } from '../critical/plan';
import { CHUNK, fillGaps, oldLine, opens, type Range } from '../expand';
import { excerpt } from '../focus';
import { mechanicalFile } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Line, toRows } from '../patch';
import type { LineMarks } from '../plugins/live';
import { QuestionPin } from '../questions/QuestionPin';
import type { Stop } from '../reading';
import { CodeRow } from '../reading-aids/CodeRow';
import { dotsOf, type Guard } from '../reading-aids/guard';
import { type LineAt, lineOf } from '../reading-aids/rows';
import { kindOf } from '../risk';
import { type Since, sinceRows } from '../since';
import { NoteCard, useTalk } from '../talk';
import { CLOSED, hold, numberIn, UNDRAWN } from './held';
import { type Shown, toPieces, toShown } from './lines';
import { changed, follow, letGo } from './settle';
import { type Thread, ThreadBox } from './ThreadBox';

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const LABEL = { generated: 'Generated', test: 'Test', doc: 'Docs', code: '' };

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

export type Steps = Exclude<ReturnType<Since['files']['get']>, 'whole' | undefined>;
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
  /** What plugins say about its lines, by the new number. */
  marks?: LineMarks;
  aids: Aids | null;
  /** The line you are on, when it is in this file. */
  cursor: LineAt | null;
  read(path: string): Promise<string>;
  onFold(path: string): void;
  onViewed(path: string): void;
  /** Which lines are not open, when the critical code comes first, and what opens some of them. */
  plan?: Plan;
  onOpen?(path: string, rows: number[]): void;
};
/** The lines of a file. It alone asks who may comment, because that is told again at every key, and the file is not drawn for it. */
function Code({ path, aids, children }: { path: string; aids: Aids | null; children: ReactNode }) {
  const { canComment, add } = useTalk();
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- one listener for every line, which can each be reached with ⇧↑ and ⇧↓
    <div
      className={`code${canComment ? ' ask-line' : ''}`}
      onClick={(e) => {
        const on = e.target instanceof HTMLElement ? e.target : null;
        const row = on?.closest<HTMLElement>('.l2');
        if (row && on?.closest('.gd')) return aids?.onGuard(row);
        const cell = on?.closest<HTMLElement>('[data-line]');
        if (canComment && cell) return add(path, Number(cell.dataset.line), cell.dataset.side as Spot['side']);
        const name = on?.closest<HTMLElement>('.nm')?.textContent;
        if (name && aids && getSelection()?.isCollapsed) return aids.onName(name);
        // Marking words with the mouse ends in a click too.
        const line = row && getSelection()?.isCollapsed ? lineOf(row, path) : null;
        if (line) aids?.onLine(line);
      }}
    >
      {children}
    </div>
  );
}

export const File = memo(function File({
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
  marks,
  aids,
  cursor,
  read,
  onFold,
  onViewed,
  plan,
  onOpen,
}: FileProps) {
  const [text, setText] = useState<string[] | null>(null);
  const [opened, setOpened] = useState<Range[]>([]);
  const [reading, setReading] = useState<'busy' | 'failed' | ''>('');
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  const open = async (from: number, to: number | null, way: 'up' | 'down' | 'all') => {
    setReading('busy');
    try {
      const lines = text ?? (await read(f.path)).replace(/\n$/, '').split('\n');
      letGo(box.current);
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
  const shown = useMemo(
    () => toShown(rows, index, { threads, spots, places, steps: !!steps, plan }),
    [rows, index, threads, spots, places, steps, plan],
  );
  const pieces = useMemo(() => toPieces(shown, drawn), [shown, drawn]);
  const openLines = useCallback(
    (lines: Shown[]) =>
      onOpen?.(
        f.path,
        lines.flatMap((x) => (x.closed && !('gap' in x.row) ? [x.row.at] : [])),
      ),
    [onOpen, f.path],
  );
  useLayoutEffect(() => (box.current ? follow(box.current) : undefined), []);
  useLayoutEffect(() => {
    if (!box.current) return;
    const add = (keys: string[]) => setDrawn((o) => new Set([...o, ...keys]));
    hold(box.current, { path: f.path, shown, draw: add, open: openLines });
    changed(box.current);
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- other pieces have other heights
  }, [f.path, shown, pieces, openLines]);
  const plain = /\.(mdx?|json|ya?ml)$/.test(f.path);
  const cut = f.path.lastIndexOf('/') + 1;
  return (
    <div className="f" ref={box} id={`f${index}`}>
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
      {plan?.cant && !viewed && (
        <div className="hr cant">Can&apos;t be judged: {plan.cant}. Look at this file on GitHub.</div>
      )}
      {rows.length > 0 && (
        <Code path={f.path} aids={aids}>
          {unread && kindOf(f.path) === 'code' && (
            <div className="pin why2 nor" id={`unread${index}`} data-stop>
              Claude has not read this file. Check it yourself.
            </div>
          )}
          {reading === 'failed' && <div className="hr minus">GitHub did not give this file. Try again.</div>}
          {pieces.flatMap(({ from, to, drawn: on, closed }) =>
            closed ? (
              <button
                type="button"
                key={`c${shown[from]!.key}`}
                className={`hr ${CLOSED}`}
                data-from={from}
                data-to={to}
                aria-expanded={false}
                onClick={(e) => {
                  letGo(box.current);
                  const lines = shown.slice(from, to);
                  openLines(lines);
                  // The button goes, so with the keyboard you go on from the first line that it stood for.
                  const at = e.detail ? undefined : lines.find((s) => s.closed);
                  const n = at && (numberIn(at, 'new') || numberIn(at, 'old'));
                  if (at && n) aids?.onLine({ path: f.path, n, side: numberIn(at, 'new') ? 'new' : 'old' });
                }}
              >
                {sayClosed(shown.slice(from, to).flatMap((s) => s.closed ?? []))}
              </button>
            ) : on ? (
              shown.slice(from, to).map((s) => {
                const r = s.row;
                if ('gap' in r)
                  return (
                    <Gap
                      key={s.key}
                      {...r}
                      busy={reading === 'busy'}
                      onOpen={(way) => void open(r.from!, r.to!, way)}
                    />
                  );
                return (
                  <Fragment key={s.key}>
                    {s.why && <div className="hr whyfirst">{capital(s.why)}</div>}
                    {s.stops.map((x) => (
                      <QuestionPin key={x.id} stop={x} />
                    ))}
                    <CodeRow
                      row={r}
                      name={s.key}
                      id={s.id}
                      className={`l2${s.id ? ' hs' : ''}${s.part ? ' r' : ''}`}
                      plain={plain}
                      fixedLeft={!!steps || !!r.extra}
                      guard={(r.right && dots.get(`n${r.right.new}`)) ?? (r.left && dots.get(`o${r.left.old}`))}
                      gone={r.left?.type === '-' && dots.has(`o${r.left.old}`)}
                      on={!!cursor && cursor.n === (cursor.side === 'new' ? r.right?.new : r.right ? 0 : r.left?.old)}
                      names={plain ? undefined : aids?.names}
                      canGuard={!!aids}
                      marks={r.right?.type === '+' ? marks?.get(r.right.new) : undefined}
                    />
                    {s.threads.map((t) => (
                      <ThreadBox key={t.id} t={t} />
                    ))}
                    {s.notes.map((n) => (
                      <NoteCard key={n.id} id={n.id} />
                    ))}
                  </Fragment>
                );
              })
            ) : (
              <div key={`u${shown[from]!.key}`} className={UNDRAWN} data-from={from} data-to={to} />
            ),
          )}
        </Code>
      )}
    </div>
  );
});

/** What a file without any of these gets, always the same ones so that it is not drawn again. */
export const NONE: { threads: Thread[]; spots: Spot[]; places: Stop[] } = { threads: [], spots: [], places: [] };
