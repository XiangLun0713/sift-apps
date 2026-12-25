import { useCallback, useMemo, useRef } from 'react';
import { refOf } from '../api';
import { Bars } from '../Bars';
import { StackMap } from '../Brief';
import { CommitView, Diff } from '../Diff';
import { Find } from '../Find';
import { LogView } from '../LogView';
import type { Pr } from '../model';
import { guardRow } from '../reading-aids/feature';
import { repoOf } from '../reading-aids/guard';
import { Under } from '../shell/Sections';
import type { Features } from './useFeatures';
import { onceDrawn } from './useScroll';
import type { Sift } from './useSift';

/** The third column: the diff, or the log, commit or map of a stack in its place. One section can stand under it. */
export function CodeColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { stack, pr, selected } = sift.rows;
  const extra = features.at(selected);
  return (
    <div id="code">
      <section id="diff" className="scroll" ref={sift.scroll.diff}>
        {extra ? (
          extra.code?.()
        ) : stack ? (
          <StackMap item={stack} onSelect={sift.moves.select} />
        ) : (
          pr && <Code sift={sift} pr={pr} />
        )}
      </section>
      {(stack || pr) && <Under sift={sift} features={features} />}
    </div>
  );
}

function Code({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { pane, reading, review } = sift;
  const { diff, glideTo } = sift.scroll;
  const { log, commit } = pane;
  const find = pane.find?.query ?? '';
  const latest = useRef(sift);
  latest.current = sift;
  const onGuard = useCallback((row: HTMLElement) => guardRow(latest.current, row), []);
  const onLine = sift.trail.pick;
  const repo = repoOf(pr);
  const aids = useMemo(
    () => ({ guards: sift.guards.all.filter((g) => g.repo === repo), onLine, onGuard }),
    [sift.guards.all, repo, onLine, onGuard],
  );
  if (log)
    return (
      <LogView
        key={log.job}
        pr={refOf(pr.raw)}
        check={log}
        whole={pane.wholeLog}
        find={find}
        position={reading.position}
        onWhole={() => pane.setWholeLog((x) => !x)}
        onHop={reading.hop}
        onReady={pane.onArrive}
        onClose={pane.closeLog}
        onGo={(id, above) => {
          pane.setStop(id);
          onceDrawn(() => {
            const e = document.getElementById(id);
            if (diff.current && e) glideTo(diff.current, e, above ? 0.75 : 0.2);
          });
        }}
      />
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
        onClose={pane.closeLog}
      />
    );
  return (
    <Diff
      key={pr.key}
      pr={pr}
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

/** The search box over the code. */
export function CodeSearch({ sift }: { sift: Sift }) {
  const { find, setFind, findStep, log, commit } = sift.pane;
  const { diff, glideTo } = sift.scroll;
  const { since, only, whole, setWhole } = sift.reading;
  if (!find || !sift.rows.pr) return null;
  return (
    <Find
      pane={diff}
      query={find.query}
      again={find.again}
      step={findStep}
      onQuery={(query) => setFind((o) => o && { ...o, query })}
      onGo={(row) => {
        if (diff.current) glideTo(diff.current, row);
      }}
      onWhole={!log && !commit && (since || only) && !whole ? () => setWhole(true) : null}
      onClose={() => setFind(null)}
    />
  );
}
