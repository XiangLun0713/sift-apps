import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { api, type LinkPlace, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { COMMENTS } from '../panels/places';
import { goLine } from '../reading-aids/goLine';
import { isThere } from '../shell/useParts';
import type { Spot } from './address';

const GONE: Record<Spot['kind'], string> = {
  comment: 'That comment is gone, or too old to show here',
  'line comment': 'That comment is gone, or too old to show here',
  review: 'That review is gone, or has nothing to show here',
  commit: 'That commit is not in this PR now',
  file: 'That file is not in this PR now',
};

/** Once the PR of a link is on screen, goes to the comment, file or commit the link points at. */
export function useLanding(sift: Sift) {
  const { moves, rows, layout, pane, trail, reading, remarks, threads, queue, scroll, notices } = sift;
  const { target } = moves;
  const { say } = notices;
  const { pr } = rows;
  const [found, setFound] = useState<{ n: number; place: LinkPlace | null }>();
  const asked = useRef(0);
  const landed = useRef(0);

  const go = (path: string, n: number | null, side: 'LEFT' | 'RIGHT') => {
    if (!pr || !n) return reading.jump(path, 0);
    const line = { path, n, side: side === 'LEFT' ? ('old' as const) : ('new' as const) };
    // Without its words, it goes to the nearest line that shows.
    void goLine({ pr, pane, reading, trail, scroll }, { line });
  };
  const land = (place: LinkPlace) => {
    if (place.kind === 'remark') {
      const said = remarks.extras?.remarks.find((r) => r.id === place.id);
      // Those of bots have their own fold in the brief.
      if (said?.bot || said?.hidden) {
        sift.shell.setFacts(true);
        layout.turn('brief');
      } else if (isThere(sift.shell.parts, notices, COMMENTS)) layout.show(COMMENTS);
      return remarks.goRemark(place.id);
    }
    if (place.kind === 'file') return go(place.path, place.line, place.side);
    if (pr?.raw.reviewThreads.nodes.some((t) => t.id === place.id)) {
      pane.showCode();
      pane.setStop(place.id);
      return threads.onThread(place.id);
    }
    // Written after the last sync. Its line is there already.
    queue.sync();
    go(place.path, place.line, 'RIGHT');
  };

  useEffect(() => {
    const spot = target?.spot;
    if (!target || !spot || landed.current === target.n) return;
    const { n } = target;
    if (rows.selected !== target.key) {
      // You went on to another PR meanwhile, so coming back later must not jump.
      if (asked.current === n) landed.current = n;
      return;
    }
    if (!pr?.files) return;
    if (asked.current !== n) {
      asked.current = n;
      if (spot.kind === 'commit') {
        sift.shell.setFacts(true);
        return pane.setCommitsOpen(true);
      }
      const paths = spot.kind === 'file' ? pr.files.map((f) => f.path) : [];
      api.linkPlace(refOf(pr.raw), spot, paths).then((place) => setFound({ n, place }), say);
      return;
    }
    if (spot.kind === 'commit') {
      if (!pane.commits) return;
      landed.current = n;
      const commit = pane.commits.find((c) => c.oid.startsWith(spot.id));
      if (!commit) say(GONE.commit);
      else if (commit.oid !== pane.commit?.oid) pane.showCommit(commit);
      return;
    }
    if (found?.n !== n) return;
    landed.current = n;
    const { place } = found;
    if (!place) return say(GONE[spot.kind]);
    // Going to a line waits for two frames, and an unfolded file must be drawn by then.
    queueMicrotask(() => flushSync(() => land(place)));
  });
}
