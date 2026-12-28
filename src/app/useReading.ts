import { createElement, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { First } from '../critical/useFirst';
import { isShut } from '../Diff';
import { placeOf, stopIds } from '../diff/held';
import type { LayoutState } from '../panels/useLayout';
import type { QuestionState } from '../questions/useQuestions';
import { rowFrom } from '../reading-aids/rows';
import type { Trail } from '../reading-aids/useTrail';
import { reviewedAt, toSince } from '../since';
import { undecided } from '../talk';
import { makePlaces, Position } from './position';
import type { Drafts } from './useDrafts';
import type { Notices } from './useNotices';
import type { Pane } from './usePane';
import type { QueueState } from './useQueue';
import type { Rows } from './useRows';
import { onceDrawn, type Scroll } from './useScroll';
import { useViewed } from './useViewed';

export type Reading = ReturnType<typeof useReading>;
/** Going through a PR: how much of its diff shows, and the places that left and right walk through. */
export function useReading(
  { me, pasts }: QueueState,
  { pr, focus, running }: Rows,
  { turn, enter }: LayoutState,
  { drafts }: Drafts,
  { stops, all: questions }: QuestionState,
  pane: Pane,
  { diff, goTo: scrollTo }: Scroll,
  { leave }: Trail,
  { say }: Notices,
  first: First,
) {
  const { stop, setStop, commit, arrived, showDiff } = pane;
  const draft = pr && drafts[pr.key];
  /** Goes to a place, and to the part it is in where only one part shows. */
  const goTo = (id: string) => {
    turn(placeOf(id)?.closest('#diff') ? 'code' : 'brief');
    return scrollTo(id);
  };
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [places] = useState(makePlaces);
  const [whole, setWhole] = useState(false);
  const [take, setTake] = useState(false);
  const { viewed, onViewed } = useViewed(pr, say, setFolds);

  const reviewed = pr && reviewedAt(pr.raw, me);
  const past = pr && reviewed ? pasts[`past:${pr.key}@${reviewed}`] : null;
  const changes = useMemo(() => (past && pr?.files ? toSince(past, pr.files) : null), [past, pr?.files]);
  // A note on the old side has no place beside the version you reviewed.
  const since = whole || draft?.notes.some((n) => n.side === 'LEFT') ? null : changes;
  /** The critical code comes first, in place of the parts that Claude picked out. */
  const ruled = first.coversPr(pr);
  const only = !ruled && !!running && !whole && !changes && !draft && !!stops.length;
  const canShorten = !!changes || (!ruled && !!running && !draft && !!stops.length);
  /** What the diff says about your last review when it cannot start from there. */
  const sinceNote =
    past === undefined
      ? 'Finding what changed since your review'
      : reviewed && !past
        ? 'GitHub no longer has the version you reviewed'
        : '';

  const noteCount = draft?.notes.length ?? 0;
  const claudes = undecided(draft).length;
  /** On your comment to the author you are still at its question. */
  const here = questions.find((q) => q.note?.id === stop)?.id ?? stop;
  /** Straight down the panel: the comments of your draft, "What to read", then the code Claude has not read. */
  const guide = useMemo(() => {
    if (!pr || pr.author === me || commit || !(pr.reading || claudes || stops.length)) return [];
    const notes = (draft?.notes ?? []).filter((n) => !n.asks);
    const missing = new Set(pr.reading?.unread.filter((u) => u.code).map((u) => u.path));
    return [
      // Those on the whole PR are shown above those on lines.
      ...notes.filter((n) => !n.path),
      ...notes.filter((n) => n.path),
      ...stops,
      ...(pr.files ?? []).flatMap((f, n) => (missing.has(f.path) ? [{ id: `unread${n}`, path: f.path }] : [])),
    ].map(({ id, path }) => ({ id, path }));
  }, [pr, me, commit, claudes, draft, stops]);
  useLayoutEffect(() => {
    if (guide.length) return places.set(guide.map((g) => g.id));
    // Without a list every change is a stop, in the order they are on screen.
    places.set(stopIds());
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the places are read from the page, so everything that redraws it counts
  }, [places, guide, pr, folds, viewed, noteCount, claudes, focus, whole, since, commit, arrived, first.by, ruled]);

  const unfold = (path: string | null | undefined) => {
    if (pr && path) setFolds((old) => ({ ...old, [`${pr.key}|${path}`]: false }));
  };
  const fold = (path: string) => {
    const f = pr?.files?.find((x) => x.path === path);
    if (pr && f)
      setFolds((old) => ({
        ...old,
        [`${pr.key}|${path}`]: !isShut(
          pr,
          f,
          stops,
          old,
          viewed,
          !!since,
          !!draft?.notes.some((n) => n.path === path),
          ruled && !since,
        ),
      }));
  };
  const latest = useRef(fold);
  latest.current = fold;
  // Never changes, because every file draws again for a new one.
  const onFold = useCallback((path: string) => latest.current(path), []);
  /** Shows the whole diff when the shorter one leaves this place out. */
  const reveal = (id: string, then: (found: boolean) => void = () => {}) => {
    showDiff();
    onceDrawn(() => {
      if (goTo(id)) return then(true);
      if (!since && !only) return then(false);
      setWhole(true);
      onceDrawn(() => then(goTo(id)));
    });
  };
  const goPlace = (id: string) => {
    const p = guide.find((x) => x.id === id);
    unfold(p?.path);
    setStop(id);
    reveal(id);
  };
  const hop = (by: 1 | -1) => {
    enter();
    const all = places.now();
    if (!all.length) return say('Every file here is folded');
    const i = all.indexOf(here);
    const next = (i < 0 ? (by > 0 ? 0 : all.length - 1) : i + by + all.length) % all.length;
    const id = all[next]!;
    if (guide.length) {
      goPlace(id);
      requestAnimationFrame(() =>
        document.querySelector('#brief .reads>button.at')?.scrollIntoView({ block: 'nearest' }),
      );
    } else {
      goTo(id);
      setStop(id);
    }
    if (i >= 0 && (next - i) * by <= 0)
      say(
        all.length === 1
          ? 'That is the only one'
          : by > 0
            ? 'That was the last one. Back to the first.'
            : 'Back to the last one',
      );
  };
  const jump = (path: string, at: number) => {
    const i = pr?.files?.findIndex((f) => f.path === path) ?? -1;
    if (!pr?.files || i < 0) return;
    leave(pr.key);
    showDiff();
    if (since || (only && !document.getElementById(`f${i}`))) setWhole(true);
    if (pr.files[i]!.patch) unfold(path);
    onceDrawn(() => {
      const f = document.getElementById(`f${i}`);
      const row = f && at ? rowFrom(f, at) : null;
      if (row) row.id ||= `row${i}-${row.dataset.at}`;
      goTo(row?.id ?? `f${i}`);
    });
  };
  const viewFile = () => {
    const column = diff.current;
    if (!pr?.files || !column) return;
    const top = column.getBoundingClientRect().top + 90;
    const all = [...column.querySelectorAll('.f')];
    const at = all.findLast((f) => f.getBoundingClientRect().top <= top) ?? all[0];
    if (at) onViewed(pr.files[Number(at.id.slice(1))]!.path);
  };
  const showTake = () => {
    setTake(!take);
    turn('brief');
    if (!take) onceDrawn(() => document.getElementById('take')?.scrollIntoView({ block: 'start' }));
  };
  const reset = useCallback(() => {
    setTake(false);
    setWhole(false);
  }, []);
  return {
    folds,
    unfold,
    onFold,
    viewed,
    onViewed,
    viewFile,
    whole,
    setWhole,
    flipWhole: () => setWhole((x) => !x),
    since,
    /** What the author changed since your review, also while the whole diff shows. */
    changes,
    sinceNote,
    only,
    canShorten,
    take,
    setTake,
    showTake,
    position: createElement(Position, { places, here }),
    reveal,
    goPlace,
    hop,
    jump,
    reset,
  };
}
