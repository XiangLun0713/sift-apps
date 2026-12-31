import { useCallback, useMemo } from 'react';
import { useTalkOf } from '../app/talk';
import type { Sift } from '../app/useSift';
import { Levels } from '../critical/Levels';
import { type Level, LEVELS } from '../critical/plan';
import { stackCounts, StackCritical, stackLevel } from '../critical/StackCritical';
import { Key } from '../Key';
import { AskContext } from '../questions/QuestionPin';
import { TalkContext } from '../talk';
import { Waits } from '../Waits';
import type { LaidFile } from './rows';
import { Tower } from './Tower';
import type { Own } from './useLayers';
import { About, Goes, WholeFile } from './WholeFile';

/** Opens this much in every PR of the stack. With everything, they read as one change. */
function chooseWhole({ first }: Sift['critical'], { onArrive }: Sift['pane'], { layers }: Own, to: Level) {
  first.choose(
    layers.map((l) => l.pr),
    to,
  );
  // Other code brings other places to go through.
  onArrive();
}
export function nextWhole({ critical, pane }: Sift, own: Own) {
  const at = LEVELS.indexOf(stackLevel(critical.first, own.layers));
  chooseWhole(critical, pane, own, LEVELS[at + 1] ?? 'critical');
}

/** The third column: every open layer as one diff, where each comment goes to the PR it is about. */
export function WholeDiff({ sift, own }: { sift: Sift; own: Own }) {
  const { reading, critical, pane } = sift;
  const { change, error, layers, by } = own;
  const { notes, setShut } = by;
  const talk = useTalkOf(sift);
  const mine = useMemo(
    () => ({
      ...talk,
      canComment: true,
      notes: notes.all,
      add: notes.add,
      edit: notes.edit,
      remove: notes.remove,
      codeOf: notes.codeOf,
      decide: (keep: boolean, id: string) => notes.edit(id, { keep }),
    }),
    [talk, notes],
  );
  const onShut = useCallback((id: string, shut: boolean) => setShut((o) => ({ ...o, [id]: shut })), [setShut]);
  if (!change || !by.laid)
    return error ? (
      <p className="mid minus" style={{ padding: 26 }}>
        {error}
      </p>
    ) : (
      <Waits says="Reading the files of every layer" shape="code" rows={12} />
    );
  const { files, undone } = by.laid;
  const { alone, doubts } = by;
  const asking = { all: alone.questions.all, author: alone.rows.pr?.author ?? '', can: true, answers: doubts.answers };
  const { first, rules } = critical;
  const { covers, isAll } = by;
  const level = covers ? stackLevel(first, layers) : 'all';
  const draw = (f: LaidFile) => (
    <WholeFile
      key={f.id}
      laid={f}
      notes={notes.under[f.id]}
      doubts={by.doubts.under[f.id]}
      now={by.prs[by.now]?.n ?? 0}
      layers={layers}
      files={by.files}
      before={by.before}
      shut={by.shut}
      onShut={onShut}
      onGo={by.onGo}
      onPut={by.onPut}
    />
  );
  return (
    <>
      <div className="dh">
        <b>The whole stack</b>
        <span>{files.length === 1 ? '1 file' : `${files.length} files`}</span>
        <span className="sp" />
        <span className="step">
          <button type="button" title="Previous" onClick={() => (isAll ? by.hop(-1) : reading.hop(-1))}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{isAll ? by.position : reading.position}</span>
          <button type="button" title="Next" onClick={() => (isAll ? by.hop(1) : reading.hop(1))}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      <div className="whole">
        <Tower by={by} />
        <div>
          {covers && (
            <Levels
              level={level}
              counts={stackCounts(first, layers, own.filesOf, rules)}
              onChoose={(to) => chooseWhole(critical, pane, own, to)}
            />
          )}
          {isAll ? (
            <AskContext value={asking}>
              <TalkContext value={mine}>
                {by.doubts.above.map((d) => (
                  <About key={d.id} doubt={d} n={by.prs[by.now]!.n} />
                ))}
                {notes.above.map((n) => (
                  <Goes key={n.id} note={n} layers={layers} />
                ))}
                {files.map(draw)}
                {undone.length > 0 && <h2 className="undone">Changed and put back</h2>}
                {undone.map(draw)}
              </TalkContext>
            </AskContext>
          ) : (
            <TalkContext value={mine}>
              <StackCritical
                layers={layers}
                files={own.filesOf}
                first={first}
                rules={rules}
                notes={notes}
                aside={(id, layer) => <Goes key={id} note={{ id, layer }} layers={layers} />}
                onGo={own.goLayer}
              />
            </TalkContext>
          )}
        </div>
      </div>
      <div className="end">
        <span>{files.length ? 'End of the stack' : 'Together these PRs change nothing.'}</span>
      </div>
    </>
  );
}
