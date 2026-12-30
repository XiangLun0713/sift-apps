import { Fragment, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { by } from '../ai/services';
import { Chevron, num } from '../bits';
import { type Plan, sayClosed } from '../critical/plan';
import { fillGaps, oldLine, opens, type Range } from '../expand';
import { excerpt } from '../focus';
import type { ChangedFile } from '../model';
import { Page } from '../page/Page';
import { linesOf } from '../page/pair';
import { isPage, useNear, usePage } from '../page/usePage';
import { Ways } from '../page/Ways';
import type { Line } from '../patch';
import type { LineMarks } from '../plugins/live';
import { QuestionPin } from '../questions/QuestionPin';
import { rowsOf } from '../quiet/lay';
import { RowNotes } from '../quiet/RowNotes';
import type { Stop } from '../reading';
import { CodeRow } from '../reading-aids/CodeRow';
import { dotsOf, type Guard } from '../reading-aids/guard';
import type { LineAt } from '../reading-aids/rows';
import { kindOf } from '../risk';
import { type Since, sinceRows } from '../since';
import { NoteCard } from '../talk';
import { FileTalk, SayOnFile } from '../whole-file/FileTalk';
import { Code } from './Code';
import { Gap } from './Gap';
import { CLOSED, hold, numberIn, UNDRAWN } from './held';
import { oneBelow, type Shown, sideOf, toPieces, toShown } from './lines';
import { Mechanical } from './Mechanical';
import { useOneColumn } from './oneColumn';
import { changed, follow, letGo } from './settle';
import { type Thread, ThreadBox } from './ThreadBox';

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const LABEL = { generated: 'Generated', test: 'Test', doc: 'Docs', code: '' };

export type Spot = { id: string; path: string; start?: number; line: number; side: 'LEFT' | 'RIGHT' };

/** Picking a line and guarding it. Null in one commit, which is not what gets merged. */
export type Aids = {
  guards: Guard[];
  onLine(line: LineAt): void;
  onGuard(row: HTMLElement): void;
  /** The names this PR changes. Pressing one shows who else uses it. */
  names: Set<string>;
  onName(name: string): void;
  /** Goes to a line elsewhere in the PR, by its place in the patch of its file. */
  onGo(path: string, at: number): void;
  /** Shows every line of the diff with this name. */
  onFollow(name: string): void;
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
export const File = memo(function File({
  file: f,
  index,
  shut,
  viewed,
  threads,
  spots: said,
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
  const spots = useMemo(() => said.filter((s) => s.line), [said]);
  const [text, setText] = useState<string[] | null>(null);
  const [opened, setOpened] = useState<Range[]>([]);
  const [reading, setReading] = useState<'busy' | 'failed' | ''>('');
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  const [way, setWay] = useState<'page' | 'lines' | ''>('');
  const load = async (then?: (lines: string[]) => void) => {
    setReading('busy');
    try {
      const lines = text ?? linesOf(await read(f.path));
      if (then) letGo(box.current);
      setText(lines);
      then?.(lines);
      setReading('');
    } catch {
      setReading('failed');
    }
  };
  const open = (from: number, to: number | null, by: 'up' | 'down' | 'all') =>
    load((lines) => setOpened((o) => [...o, opens(from, to ?? lines.length, by)]));
  const base = useMemo(() => {
    if (shut || !f.patch) return [];
    if (steps)
      return sinceRows(steps, [
        ...threads.filter((t) => !t.isResolved && t.line).map((t) => t.line!),
        ...spots.map((s) => s.line),
      ]);
    const all = rowsOf(f);
    return only ? excerpt(all, places) : all;
  }, [f, shut, only, places, steps, threads, spots]);
  const rows = useMemo(() => {
    if (!f.patch || f.status === 'removed') return base;
    // Beside the version you reviewed, the old number of an opened line is not known.
    return fillGaps(base, {
      all: only && !steps ? rowsOf(f) : undefined,
      text,
      opened,
      old: steps ? () => 0 : oldLine(f.patch),
      tail: f.status !== 'added' || only || !!steps,
    });
  }, [base, f, only, steps, text, opened]);
  // Seen from the whole file, so that lines you open or a shorter diff never change it.
  const side = useMemo(() => sideOf(steps ? base : rowsOf(f)), [steps, base, f]);
  const dots = useMemo(
    () => dotsOf(aids?.guards.filter((g) => g.path === f.path) ?? [], rows),
    [aids?.guards, f.path, rows],
  );
  const count = (type: Line['type'], all: number) =>
    num(steps ? steps.filter((s) => s.line.type === type).length : all);
  const one = useOneColumn() && !side;
  const shown = useMemo(() => {
    const all = toShown(rows, index, { threads, spots, places, steps: !!steps, plan });
    return one ? oneBelow(all) : all;
  }, [rows, index, threads, spots, places, steps, plan, one]);
  const canPage = isPage(f.path) && !!f.patch && f.status !== 'removed' && !steps && !only && !shut;
  // Where the critical code comes first, a document stays as short as the rule made it, until you ask for its page.
  const asPage = canPage && (way ? way === 'page' : !plan?.closed.size);
  const page = usePage(f, asPage, text, reading === 'failed', shown);
  useNear(box, !!page?.waits, () => void load());
  const turnTo = (to: 'page' | 'lines') => {
    letGo(box.current);
    if (reading === 'failed') setReading('');
    setWay(to);
  };
  const paged = !!page;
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
    hold(box.current, {
      path: f.path,
      shown,
      wide: one || !!side,
      draw: add,
      open: openLines,
      lines: paged ? () => setWay('lines') : null,
    });
    changed(box.current);
  }, [f.path, shown, pieces, openLines, paged, side, one]);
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
          {unread && <span className="unr">Not read by {by('read')}</span>}
          {f.patch && !steps && kindOf(f.path) === 'code' && <Mechanical file={f} />}
          {(shut || !f.patch) && !viewed && (
            <span>{f.patch ? LABEL[kindOf(f.path)] : f.add + f.del ? 'No text from GitHub' : 'No changed lines'}</span>
          )}
          <span className="plus">+{count('+', f.add)}</span>
          <span className="minus">−{count('-', f.del)}</span>
        </span>
        {canPage && <Ways page={paged} onTurn={turnTo} />}
        <SayOnFile path={f.path} />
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
      {!shut && <FileTalk threads={threads} spots={said} />}
      {page && <Page path={f.path} page={page} shown={shown} onGo={aids?.onGo} />}
      {!page && rows.length > 0 && (
        <Code path={f.path} aids={aids} side={one ? 'each' : side}>
          {unread && kindOf(f.path) === 'code' && (
            <div className="pin why2 nor" id={`unread${index}`} data-stop>
              {by('read')} has not read this file. Check it yourself.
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
                    {r.notes && <RowNotes notes={r.notes} onGo={aids?.onGo} />}
                    {s.stops.map((x) => (
                      <QuestionPin key={x.id} stop={x} />
                    ))}
                    <CodeRow
                      row={r}
                      name={s.key}
                      id={s.id}
                      className={`l2${s.id ? ' hs' : ''}${s.part ? ' r' : ''}${s.quiet ? ' quiet' : ''}${s.about ? ' spanned' : ''}`}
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
