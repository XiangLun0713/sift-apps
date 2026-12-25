import { Fragment, memo, useMemo, useState } from 'react';
import { Chevron, num } from '../bits';
import { CHUNK, fillGaps, oldLine, opens, type Range } from '../expand';
import { excerpt } from '../focus';
import { mechanicalFile } from '../mechanical';
import type { ChangedFile } from '../model';
import { type Line, toRows } from '../patch';
import { QuestionPin } from '../questions/QuestionPin';
import type { Stop } from '../reading';
import { CodeRow } from '../reading-aids/CodeRow';
import { dotsOf, type Guard } from '../reading-aids/guard';
import { type LineAt, lineOf } from '../reading-aids/rows';
import { kindOf } from '../risk';
import { type Since, sinceRows } from '../since';
import { NoteCard, useTalk } from '../talk';
import { type Thread, ThreadBox } from './ThreadBox';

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
  aids: Aids | null;
  /** The line you are on, when it is in this file. */
  cursor: LineAt | null;
  read(path: string): Promise<string>;
  onFold(path: string): void;
  onViewed(path: string): void;
};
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
        // biome-ignore lint/a11y/noStaticElementInteractions: one listener for every line, which can each be reached with ⇧↑ and ⇧↓
        // biome-ignore lint/a11y/useKeyWithClickEvents: the same, and keys are handled for the whole window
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

/** What a file without any of these gets, always the same ones so that it is not drawn again. */
export const NONE: { threads: Thread[]; spots: Spot[]; places: Stop[] } = { threads: [], spots: [], places: [] };
