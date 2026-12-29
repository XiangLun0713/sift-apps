import { Fragment, memo, useMemo, useState } from 'react';
import type { StackLayer } from '../api';
import type { Sift } from '../app/useSift';
import { Chevron, num } from '../bits';
import { Levels } from '../critical/Levels';
import { type Level, LEVELS } from '../critical/plan';
import { stackCounts, stackCovers, StackCritical, stackLevel } from '../critical/StackCritical';
import { Key } from '../Key';
import { keyOf } from '../model';
import { type Line, pairUp, tokens } from '../patch';
import { kindOf } from '../risk';
import type { StackState } from './useStack';
import { type Piece, type StackFile, type StackLine, toShow } from './whole';

type Go = StackState['goLine'];

const Text = ({ line }: { line: Line }) =>
  tokens(line.text).map((t, i) => (
    // eslint-disable-next-line react/no-array-index-key -- the parts of one line never move
    <span key={i} className={t.kind || undefined}>
      {t.text}
    </span>
  ));

const Side = ({ line, n }: { line: Line | null; n: 'old' | 'new' }) => {
  const tone = { '+': 'a', '-': 'd', ' ': '' }[line?.type ?? ' '];
  return (
    <>
      <i className={tone}>{line?.[n] || ''}</i>
      <span className={line ? tone : 'e'}>{line && <Text line={line} />}</span>
    </>
  );
};

type FileProps = { file: StackFile; index: number; layers: StackLayer[]; onGo: Go };
/** The changed lines of one piece, with the PR that wrote them over each run. */
function Lines({ piece, id, layers, onGo }: { piece: Piece; id: string } & Omit<FileProps, 'file' | 'index'>) {
  const rows = useMemo(() => pairUp(toShow(piece.lines ?? [])), [piece]);
  let writer = -1;
  let inChange = false;
  return rows.map((r, i) => {
    const key = `${id}-${i}`;
    if ('gap' in r) {
      inChange = false;
      return (
        <div className="hr" key={key}>
          {r.gap}
        </div>
      );
    }
    const line = (r.right?.type === '+' ? r.right : r.left?.type === '-' ? r.left : null) as StackLine | null;
    const starts = !!line && !inChange;
    const says = !!line && (starts || line.from !== writer);
    inChange = !!line;
    if (line) writer = line.from;
    const pr = line && layers[line.from]!.pr;
    return (
      <Fragment key={key}>
        {says && pr && (
          <button
            type="button"
            className="layer"
            title={`Go to this line in #${pr.number}`}
            onClick={() => onGo({ key: keyOf(pr), path: line.path, at: line.was })}
          >
            <b>#{pr.number}</b> {pr.title}
          </button>
        )}
        <div className={`l2${starts ? ' hs' : ''}`} id={starts ? key : undefined}>
          <Side line={r.left} n="old" />
          <Side line={r.right} n="new" />
        </div>
      </Fragment>
    );
  });
}

const File = memo(function File({ file: f, index, layers, onGo }: FileProps) {
  const [shut, setShut] = useState(kindOf(f.path) === 'generated');
  const all = f.pieces.flatMap((p) => p.lines ?? []);
  const count = (type: Line['type']) => num(all.filter((l) => l.type === type).length);
  const cut = f.path.lastIndexOf('/') + 1;
  return (
    <div className="f">
      <div className="fh">
        <button type="button" className="fold" aria-expanded={!shut} onClick={() => setShut(!shut)}>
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
      {!shut && (
        <div className="code">
          {f.pieces.map((p, k) => {
            const names = p.layers.map((n) => `#${layers[n]!.pr.number}`).join(', ');
            return (
              <Fragment key={names}>
                {f.pieces.length > 1 && (
                  <div className="hr">
                    {names}
                    {k > 0 && ' does not fit on the layers before it, so it is shown by itself'}
                  </div>
                )}
                {p.lines ? (
                  <Lines piece={p} id={`w${index}-${k}`} layers={layers} onGo={onGo} />
                ) : (
                  <div className="hr">GitHub gives no text for this change. Look at it in {names}.</div>
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
});

/** Opens this much in every PR of the stack. With everything, they read as one change. */
function chooseWhole({ first }: Sift['critical'], { onArrive }: Sift['pane'], { layers }: StackState, to: Level) {
  first.choose(
    layers.map((l) => l.pr),
    to,
  );
  // Other code brings other places to go through.
  onArrive();
}
export function nextWhole({ critical, pane }: Sift, own: StackState) {
  const at = LEVELS.indexOf(stackLevel(critical.first, own.layers));
  chooseWhole(critical, pane, own, LEVELS[at + 1] ?? 'critical');
}

/** The third column: every open layer as one diff. Nothing can be decided here, because a review belongs to one PR. */
export function WholeDiff({ sift: { reading, critical, pane }, own }: { sift: Sift; own: StackState }) {
  const { change, error, layers } = own;
  if (!change)
    return (
      <p className={error ? 'mid minus' : 'mid'} style={{ padding: 26 }}>
        {error ?? 'Reading the files of every layer'}
      </p>
    );
  const { files } = change;
  const { first, rules } = critical;
  const covers = stackCovers(first, layers, own.filesOf);
  const level = covers ? stackLevel(first, layers) : 'all';
  return (
    <>
      <div className="dh">
        <b>The whole stack</b>
        <span>{files.length === 1 ? '1 file' : `${files.length} files`}</span>
        <span className="sp" />
        <span className="step">
          <button type="button" title="Previous" onClick={() => reading.hop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{reading.position}</span>
          <button type="button" title="Next" onClick={() => reading.hop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      {covers && (
        <Levels
          level={level}
          counts={stackCounts(first, layers, own.filesOf, rules)}
          onChoose={(to) => chooseWhole(critical, pane, own, to)}
        />
      )}
      {level === 'all' ? (
        files.map((f, i) => <File key={f.path} file={f} index={i} layers={layers} onGo={own.goLine} />)
      ) : (
        <StackCritical layers={layers} files={own.filesOf} first={first} rules={rules} onGo={own.goLayer} />
      )}
      <div className="end">
        <span>{files.length ? 'End of the stack' : 'Together these PRs change nothing.'}</span>
      </div>
    </>
  );
}
