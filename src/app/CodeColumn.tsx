import { useCallback, useMemo, useRef } from 'react';
import { StackMap } from '../brief/StackBrief';
import { Now } from '../calm/Now';
import { OnePage } from '../calm/OnePage';
import { Room } from '../calm/Room';
import { Diff } from '../Diff';
import { CommitView } from '../diff/CommitView';
import { useRoom } from '../diff/oneColumn';
import { Find } from '../Find';
import { MapBar } from '../map/MapBar';
import { changesKey, type Pr } from '../model';
import { AskContext } from '../questions/QuestionPin';
import { useSeen } from '../questions/useSeen';
import { guardRow } from '../reading-aids/feature';
import { repoOf } from '../reading-aids/guard';
import type { Features } from './useFeatures';
import { onceDrawn } from './useScroll';
import type { Sift } from './useSift';

/** The code: the diff, or a commit or the map of a stack in its place. */
export function CodeColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { stack, pr, selected } = sift.rows;
  const extra = features.at(selected);
  // The calm brief or the margin asks the question itself, so here it only marks its line, unless the brief is out of sight.
  const can = sift.answers.can && !sift.layout.sheet && (sift.calm.all || sift.layout.hidesBrief);
  useRoom(
    sift.scroll.diff,
    sift.look.code,
    `${selected} ${sift.layout.sheet} ${sift.calm.beside} ${sift.reading.only}`,
  );
  return (
    <section id="diff" className="scroll" ref={sift.scroll.diff}>
      {extra ? (
        sift.layout.sheet ? (
          <OnePage sift={sift} features={features} now={null}>
            {extra.code?.()}
          </OnePage>
        ) : (
          extra.code?.()
        )
      ) : stack ? (
        sift.layout.sheet ? (
          <OnePage sift={sift} features={features} now={null}>
            <StackMap item={stack} onSelect={sift.moves.select} />
          </OnePage>
        ) : (
          <StackMap item={stack} onSelect={sift.moves.select} />
        )
      ) : (
        pr && (
          <AskContext value={{ all: sift.questions.all, author: pr.author, answers: sift.answers, can }}>
            <Code sift={sift} pr={pr} features={features} />
          </AskContext>
        )
      )}
    </section>
  );
}

function Code({ sift, pr, features }: { sift: Sift; pr: Pr; features: Features }) {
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
  const onGo = useCallback((path: string, at: number) => latest.current.reading.jump(path, at), []);
  const onFollow = useCallback((name: string) => {
    latest.current.map.follow(name);
    // The first of the two presses went to who else uses it, and the keys would go there.
    onceDrawn(() => document.querySelector<HTMLElement>('.nms :focus')?.blur());
  }, []);
  const { names } = sift.uses;
  const aids = useMemo(
    () => ({
      guards: sift.guards.all.filter((g) => g.repo === repo),
      onLine,
      onGuard,
      onName,
      onGo,
      onFollow,
      names: new Set(names),
    }),
    [sift.guards.all, repo, onLine, onGuard, onName, onGo, onFollow, names],
  );
  const { sheet } = sift.layout;
  const step = reading.only ? reading.steps.find((s) => s.id === reading.here) : undefined;
  if (commit)
    return (
      <CommitView
        key={commit.oid}
        pr={pr}
        commit={commit}
        position={reading.position}
        find={find}
        scroll={sift.scroll}
        onHop={reading.hop}
        onStep={pane.stepCommit}
        onReady={pane.onArrive}
        onClose={pane.closeCommit}
      />
    );
  /** What to do now says beside the code which place this is, and one count is enough. */
  const counted = !sift.calm.all && !sift.layout.hidesBrief && reading.steps.length > 0;
  const code = (
    <Diff
      key={pr.key}
      pr={pr}
      failed={sift.queue.failed[changesKey(pr.raw)]}
      stops={sift.questions.stops}
      spots={review.spots}
      folds={reading.folds}
      viewed={reading.viewed}
      position={counted ? null : reading.position}
      onFold={reading.onFold}
      onFoldAll={reading.foldAll}
      scroll={sift.scroll}
      onViewed={reading.onViewed}
      onHop={reading.hop}
      only={reading.short}
      alone={step ?? null}
      since={reading.since}
      whole={reading.whole}
      find={find}
      map={
        <MapBar
          pr={pr}
          pane={diff}
          viewed={reading.viewed}
          map={sift.map}
          scroll={sift.scroll}
          buttons={sift.calm.has('gone')}
          onJump={reading.jump}
        />
      }
      onWhole={reading.canShorten ? reading.flipWhole : null}
      note={reading.sinceNote}
      aids={aids}
      cursor={sift.trail.cursor}
      first={sift.critical}
    />
  );
  if (!sheet) return code;
  const now = <Now key={pr.key} sift={sift} pr={pr} bare={reading.only} />;
  return reading.only ? (
    <Room sift={sift} pr={pr} step={step} now={now}>
      {step && code}
    </Room>
  ) : (
    <OnePage sift={sift} features={features} now={now}>
      {code}
    </OnePage>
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
