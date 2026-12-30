import { Fragment, memo } from 'react';
import type { StackLayer } from '../api';
import { Chevron, num } from '../bits';
import { Code } from '../diff/Code';
import { type ChangedFile, keyOf } from '../model';
import type { Line } from '../patch';
import type { Doubt } from '../questions/doubts';
import { QuestionPin } from '../questions/QuestionPin';
import { CodeRow } from '../reading-aids/CodeRow';
import { kindOf } from '../risk';
import { NoteCard } from '../talk';
import { freshAt, type Read } from './fresh';
import { type CodeRow as Both, type LaidFile, lineIn, seamLine, type StackRow, type Target } from './rows';
import type { StackState } from './useStack';
import type { Place, StackLine } from './whole';

/** More lines than this that a later PR changes again stay behind a button. */
const MANY = 12;

export type Placed = { id: string; layer: number };
type Shared = {
  layers: StackLayer[];
  files: ChangedFile[][];
  /** What you read of each PR in an earlier review. */
  before: Read[];
  shut: Record<string, boolean>;
  onShut(id: string, shut: boolean): void;
  onGo: StackState['goLine'];
  onPut(at: Target): void;
};
type FileProps = Shared & {
  laid: LaidFile;
  notes: Record<string, Placed[]> | undefined;
  /** The questions about the PR you decide about now. */
  doubts: Record<string, Doubt[]> | undefined;
  /** The number of that PR. */
  now: number;
};

/** Your comment, with the PR that it goes to. */
export const Goes = ({ note, layers }: { note: Placed; layers: StackLayer[] }) => (
  <div className="goes">
    <span className="mid">Goes to #{layers[note.layer]!.pr.number}</span>
    <NoteCard id={note.id} />
  </div>
);

/** A question, with the PR that it is about. */
export const About = ({ doubt, n }: { doubt: Doubt; n: number }) => (
  <div className="goes">
    <span className="mid">About #{n}</span>
    <QuestionPin stop={doubt} />
  </div>
);

type SeamProps = Shared & { row: Extract<StackRow, { over: unknown }> };
/** Lines of one PR that a later one changes again, in front of what stands there now. */
function Seam({ row: { id, over, from, by }, layers, files, shut, onShut, onPut }: SeamProps) {
  const [low, high] = [layers[from]!.pr.number, layers[by]!.pr.number];
  const wrote = over.every((o) => o.line.type === '+');
  const words = `#${low} ${wrote ? 'wrote' : 'changed'} this, and #${high} already changes it again`;
  const closed = shut[id] ?? over.length > MANY;
  if (closed)
    return (
      <button type="button" className="over" id={id} aria-expanded={false} onClick={() => onShut(id, false)}>
        {words}. Show {num(over.length)} lines
      </button>
    );
  return (
    <div className="over" id={id}>
      <p>{words}</p>
      {over.map(({ line }, i) => {
        const own = lineIn(files, line);
        const [side, n] = line.type === '-' ? (['LEFT', own?.old] as const) : (['RIGHT', own?.new] as const);
        return (
          <div
            key={`${line.type}${line.path}${line.was}`}
            id={seamLine(id, i)}
            data-row={seamLine(id, i)}
            className={line.type === '-' ? 'd' : 'a'}
          >
            <button
              type="button"
              title={`Comment on this line in #${low}`}
              disabled={!n}
              onClick={() => n && onPut({ layer: from, path: line.path, side, from: n, line: n })}
            >
              {n}
            </button>
            <span>{line.text}</span>
          </div>
        );
      })}
    </div>
  );
}

const changedOf = ({ left, right }: Both): StackLine[] =>
  [...new Set([left, right].filter((l) => !!l && l.type !== ' '))] as StackLine[];
const isKnown = (row: Both, before: Read[]) => {
  const at: Place[] = changedOf(row);
  return at.length > 0 && !freshAt(at, before);
};

/** One file of the whole, each run of lines with the PR that wrote it. */
export const WholeFile = memo(function WholeFile({ laid, notes, doubts, now, ...shared }: FileProps) {
  const { layers, shut, onShut, onGo, before } = shared;
  const { file: f, id } = laid;
  const closed = shut[id] ?? kindOf(f.path) === 'generated';
  const all = f.pieces.flatMap((p) => p.lines ?? []);
  const count = (type: Line['type']) => num(all.filter((l) => l.type === type).length);
  const cut = f.path.lastIndexOf('/') + 1;
  return (
    <div className="f" id={id}>
      <div className="fh">
        <button type="button" className="fold" aria-expanded={!closed} onClick={() => onShut(id, !closed)}>
          <Chevron />
          <span className="n">
            &lrm;<i>{f.path.slice(0, cut)}</i>
            {f.path.slice(cut)}
          </span>
        </button>
        <span className="k">
          {f.was !== f.path && <span title={`It was ${f.was}`}>Renamed</span>}
          {f.status === 'removed' && <span>Removed</span>}
          <span>{f.layers.map((n) => `#${layers[n]!.pr.number}`).join(' ')}</span>
          <span className="plus">+{count('+')}</span>
          <span className="minus">−{count('-')}</span>
        </span>
      </div>
      {!closed &&
        laid.pieces.map(({ id: name, piece, rows }, k) => {
          const names = piece.layers.map((n) => `#${layers[n]!.pr.number}`).join(', ');
          return (
            <Code key={name} path={name} aids={null} side={laid.side}>
              {laid.pieces.length > 1 && (
                <div className="hr">
                  {names}
                  {k > 0 && ' does not fit on the layers before it, so it is shown by itself'}
                </div>
              )}
              {!piece.lines && <div className="hr">GitHub gives no text for this change. Look at it in {names}.</div>}
              {rows.map((row) => {
                const line = 'says' in row ? (row.right?.type === '+' ? row.right : row.left) : null;
                const pr = 'says' in row && row.says !== null ? layers[row.says]!.pr : null;
                return (
                  <Fragment key={row.id}>
                    {pr && line && (
                      <button
                        type="button"
                        className="layer"
                        title={`Go to this line in #${pr.number}`}
                        onClick={() => onGo({ key: keyOf(pr), path: line.path, at: line.was })}
                      >
                        <b>#{pr.number}</b> {pr.title}
                      </button>
                    )}
                    {doubts?.[row.id]?.map((d) => (
                      <About key={d.id} doubt={d} n={now} />
                    ))}
                    {'gap' in row ? (
                      <div className="hr">{row.gap}</div>
                    ) : 'over' in row ? (
                      <Seam row={row} {...shared} />
                    ) : (
                      <CodeRow
                        row={{ left: row.left, right: row.right, at: 0 }}
                        name={row.id}
                        id={row.id}
                        className={`l2${row.starts ? ' hs' : ''}${isKnown(row, before) ? ' quiet' : ''}`}
                        plain={false}
                        fixedLeft={false}
                        guard={null}
                        gone={false}
                        on={false}
                        canGuard={false}
                        names={undefined}
                      />
                    )}
                    {notes?.[row.id]?.map((n) => (
                      <Goes key={n.id} note={n} layers={layers} />
                    ))}
                  </Fragment>
                );
              })}
            </Code>
          );
        })}
    </div>
  );
});
