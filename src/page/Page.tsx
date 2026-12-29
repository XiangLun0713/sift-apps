import './page.css';
import { useState } from 'react';
import { PARTS, WHOLE } from '../diff/held';
import type { Shown } from '../diff/lines';
import { ThreadBox } from '../diff/ThreadBox';
import type { Line } from '../patch';
import { QuestionPin } from '../questions/QuestionPin';
import { RowNotes } from '../quiet/RowNotes';
import { NoteCard, type Side, useTalk } from '../talk';
import { wordsOf } from './inline';
import { seen } from './make';
import type { Drawn, PageState } from './usePage';

const rowsIn = (p: Drawn, shown: Shown[]) =>
  p.rows.flatMap((i) => {
    const s = shown[i]!;
    return 'gap' in s.row ? [] : [{ s, row: s.row }];
  });
type Told = ReturnType<typeof rowsIn>;
const oldIn = (l: Line | null) => (l?.type === '-' ? l : null);
const newIn = (l: Line | null) => (l?.type === '+' ? l : null);

/** The lines themselves, as they are in the file. */
const Lines = ({ rows }: { rows: Told }) => (
  <pre className="md-src">
    {rows.flatMap(({ s, row: { left, right } }) => [
      oldIn(left) && (
        <span key={`o${s.key}`} className="md-line md-d">
          − {seen(left!.text) as string[]}
        </span>
      ),
      newIn(right) && (
        <span key={`n${s.key}`} className="md-line md-a">
          + {seen(right!.text) as string[]}
        </span>
      ),
    ])}
  </pre>
);
/** The lines GitHub takes a comment on for this part: those on the new side, or on the old one when all of it is gone. */
function commentOn(rows: Told): { from: number; to: number; side: Side } | null {
  const now = rows.flatMap(({ row }) => (row.right && !row.extra ? [row.right.new] : []));
  if (now.length) return { from: now[0]!, to: now.at(-1)!, side: 'RIGHT' };
  const old = rows.flatMap(({ row }) => (oldIn(row.left) ? [row.left!.old] : []));
  return old.length ? { from: old[0]!, to: old.at(-1)!, side: 'LEFT' } : null;
}

type PartProps = { path: string; part: Drawn; rows: Told; onGo?(path: string, at: number): void };
function PartOf({ path, part: p, rows, onGo }: PartProps) {
  const { canComment, add } = useTalk();
  const [open, setOpen] = useState(false);
  const on = commentOn(rows);
  const lines = p.news && (open || !p.says);
  const kind = !p.news ? '' : !p.b ? ' gone' : p.a ? ' both' : ' new';
  const news = rows.flatMap(({ row }) => [
    ...(newIn(row.right) ? [`RIGHT${row.right!.new}`] : []),
    ...(oldIn(row.left) ? [`LEFT${row.left!.old}`] : []),
  ]);
  const notes = rows.flatMap(({ row }) => row.notes ?? []);
  return (
    <>
      {notes.length > 0 && <RowNotes notes={notes} onGo={onGo} />}
      {rows.flatMap(({ s }) => s.stops.map((x) => <QuestionPin key={x.id} stop={x} />))}
      <div
        className={`${PARTS}${kind}${rows.some(({ s }) => s.part) ? ' r' : ''}`}
        data-rows={rows.map(({ s }) => s.key).join(' ')}
        data-at={rows[0]?.row.at.toFixed(4)}
        data-lines={news.join(' ')}
      >
        {/* Each change is a stop, just as among the lines, so the count is the same in both. */}
        {rows.map(({ s }) => s.id && <span key={s.id} className="hs" id={s.id} />)}
        <span className="md-gut">
          {canComment && on ? (
            <button
              type="button"
              title="Comment on this part"
              aria-label={`Comment on the part at line ${on.from}`}
              data-from={on.from}
              data-line={on.to}
              data-side={on.side}
              onClick={() => add(path, on.to, on.side, { from: on.from })}
            >
              {p.b?.from ?? '−'}
            </button>
          ) : (
            (p.b?.from ?? '−')
          )}
        </span>
        <div className="mdtext">
          {p.node}
          {!p.says && p.news && <p className="md-says">A reader sees no change here. The file changed like this:</p>}
          {lines && <Lines rows={rows} />}
        </div>
        {p.news && p.says && (
          <button type="button" className="btn sm bare md-peek" aria-pressed={open} onClick={() => setOpen(!open)}>
            Lines
          </button>
        )}
      </div>
      {rows.flatMap(({ s }) => s.threads.map((t) => <ThreadBox key={t.id} t={t} />))}
      {rows.flatMap(({ s }) => s.notes.map((n) => <NoteCard key={n.id} id={n.id} />))}
    </>
  );
}

type Props = { path: string; page: PageState; shown: Shown[]; onGo?(path: string, at: number): void };
/** A document as its reader gets it, with what changed marked in it. */
export function Page({ path, page: { parts, near, waits }, shown, onGo }: Props) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const on = (i: number) => near.has(i) || opened.has(i);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i++) {
    const from = i;
    if (on(i)) {
      out.push(<PartOf key={i} path={path} part={parts[i]!} rows={rowsIn(parts[i]!, shown)} onGo={onGo} />);
      continue;
    }
    while (i + 1 < parts.length && !on(i + 1)) i++;
    const all = parts.slice(from, i + 1);
    const count = all.at(-1)!.b!.to - all[0]!.b!.from + 1;
    const heads = all.flatMap(({ b }) => (b?.type === 'heading' ? [wordsOf(b.text)] : []));
    out.push(
      <button
        type="button"
        key={i}
        className="hr md-rest"
        aria-expanded={false}
        onClick={() => setOpened(new Set([...opened, ...all.map((_, k) => from + k)]))}
      >
        {count} {count === 1 ? 'line' : 'lines'} not changed{heads.length > 0 && <span>{heads.join(', ')}</span>}
      </button>,
    );
  }
  return (
    <div className="page">
      {/* What looks for words looks through the lines, which are the file itself. */}
      <div className={WHOLE} data-from={0} data-to={shown.length} />
      {waits ? (
        <div className="hr">
          Reading the page
          {shown.map((s) => s.id && <span key={s.id} className="hs" id={s.id} />)}
        </div>
      ) : (
        out
      )}
    </div>
  );
}
