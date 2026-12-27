import { useCallback, useMemo, useRef } from 'react';
import { Bars } from '../Bars';
import { StackMap } from '../brief/StackBrief';
import { Diff } from '../Diff';
import { CommitView } from '../diff/CommitView';
import { Find } from '../Find';
import type { Pr } from '../model';
import { AskContext } from '../questions/QuestionPin';
import { useSeen } from '../questions/useSeen';
import { guardRow } from '../reading-aids/feature';
import { repoOf } from '../reading-aids/guard';
import { Under } from '../shell/Sections';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

/** The third column: the diff, or a commit or the map of a stack in its place. One section can stand under it. */
export function CodeColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { stack, pr, selected } = sift.rows;
  const extra = features.at(selected);
  return (
    <div id="code" className={sift.shell.over?.to === 'code' ? 'drop' : undefined}>
      <section id="diff" className="scroll" ref={sift.scroll.diff}>
        {extra ? (
          extra.code?.()
        ) : stack ? (
          <StackMap item={stack} onSelect={sift.moves.select} />
        ) : (
          pr && (
            <AskContext value={{ all: sift.questions.all, author: pr.author, ...sift.answers }}>
              <Code sift={sift} pr={pr} />
            </AskContext>
          )
        )}
      </section>
      {(stack || pr) && <Under sift={sift} features={features} />}
    </div>
  );
}

function Code({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { pane, reading, review } = sift;
  const { diff } = sift.scroll;
  const { commit } = pane;
  const find = pane.find && !pane.find.log ? pane.find.query : '';
  useSeen(pr, diff, !!commit);
  const latest = useRef(sift);
  latest.current = sift;
  const onGuard = useCallback((row: HTMLElement) => guardRow(latest.current, row), []);
  const onLine = sift.trail.pick;
  const repo = repoOf(pr);
  const onName = useCallback((name: string) => latest.current.uses.show(name), []);
  const { names } = sift.uses;
  const aids = useMemo(
    () => ({ guards: sift.guards.all.filter((g) => g.repo === repo), onLine, onGuard, onName, names: new Set(names) }),
    [sift.guards.all, repo, onLine, onGuard, onName, names],
  );
  if (commit)
    return (
      <CommitView
        key={commit.oid}
        pr={pr}
        commit={commit}
        position={reading.position}
        find={find}
        onHop={reading.hop}
        onStep={pane.stepCommit}
        onReady={pane.onArrive}
        onClose={pane.closeCommit}
      />
    );
  return (
    <Diff
      key={pr.key}
      pr={pr}
      stops={sift.questions.stops}
      spots={review.spots}
      folds={reading.folds}
      viewed={reading.viewed}
      position={reading.position}
      onFold={reading.onFold}
      onViewed={reading.onViewed}
      onHop={reading.hop}
      only={reading.only}
      since={reading.since}
      whole={reading.whole}
      find={find}
      map={<Bars pr={pr} pane={diff} onJump={reading.jump} />}
      onWhole={reading.canShorten ? reading.flipWhole : null}
      note={reading.sinceNote}
      aids={aids}
      cursor={sift.trail.cursor}
    />
  );
}

/** The search box over the code. It looks in the log instead when you were in there. */
export function CodeSearch({ sift }: { sift: Sift }) {
  const { find, setFind, findStep, logLines, commit } = sift.pane;
  const { diff, glideTo } = sift.scroll;
  const { since, only, whole, setWhole } = sift.reading;
  if (!find || !sift.rows.pr) return null;
  const pane = find.log ? logLines : diff;
  return (
    <Find
      key={find.log ? 'log' : 'diff'}
      pane={pane}
      name={find.log ? 'Find in the log' : 'Find in the diff'}
      query={find.query}
      again={find.again}
      step={findStep}
      onQuery={(query) => setFind((o) => o && { ...o, query })}
      onGo={(row) => {
        if (pane.current) glideTo(pane.current, row);
      }}
      onWhole={!find.log && !commit && (since || only) && !whole ? () => setWhole(true) : null}
      onClose={() => setFind(null)}
    />
  );
}
