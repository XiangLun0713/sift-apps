import { createElement, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readNow } from '../calm/progress';
import type { CalmState } from '../calm/useCalm';
import { useNextUnread } from '../calm/useNextUnread';
import { DECIDE, useSteps } from '../calm/useSteps';
import type { First } from '../critical/useFirst';
import { isShut } from '../Diff';
import { placeOf, stopIds } from '../diff/held';
import type { LayoutState } from '../panels/useLayout';
import { belongs } from '../questions/doubts';
import type { QuestionState } from '../questions/useQuestions';
import { lookNow } from '../questions/useSeen';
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
  { turn, enter, hidesBrief }: LayoutState,
  { drafts }: Drafts,
  { stops, looked, all: questions }: QuestionState,
  pane: Pane,
  { diff, goTo: scrollTo }: Scroll,
  { leave }: Trail,
  { say }: Notices,
  first: First,
  { all: everything, beta, beside, focused }: CalmState,
) {
  const { stop, setStop, commit, find, arrived, showDiff } = pane;
  const draft = pr && drafts[pr.key];
  /** Goes to a place, and to the part it is in where only one part shows. */
  const goTo = (id: string) => {
    turn(placeOf(id)?.closest('#diff') ? 'code' : 'brief');
    return scrollTo(id);
  };
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [places] = useState(makePlaces);
  const [whole, setWhole] = useState(false);
  /** In focus mode you went on from the title, and there was no place to go to yet. One that comes later is still next. */
  const [begun, setBegun] = useState(false);
  const [take, setTake] = useState(false);
  const { viewed, onViewed } = useViewed(pr, say, setFolds);

  const reviewed = pr && reviewedAt(pr.raw, me);
  const past = pr && reviewed ? pasts[`past:${pr.key}@${reviewed}`] : null;
  const changes = useMemo(() => (past && pr?.files ? toSince(past, pr.files) : null), [past, pr?.files]);
  // A note on the old side has no place beside the version you reviewed.
  const since = whole || draft?.notes.some((n) => n.side === 'LEFT') ? null : changes;
  /** The critical code comes first, in place of the parts that Claude picked out. */
  const ruled = first.coversPr(pr);
  /** What the diff says about your last review when it cannot start from there. */
  const sinceNote =
    past === undefined
      ? 'Finding what changed since your review'
      : reviewed && !past
        ? 'Sift cannot tell what is new since your review'
        : '';

  const noteCount = draft?.notes.length ?? 0;
  const claudes = undecided(draft).length;
  /** On the comment about a doubt you are still at that doubt. */
  const here = questions.find((q) => q.note?.id === stop || q.draft?.id === stop)?.id ?? stop;
  /** Straight down the panel: your own comments, "What to read", then the code Claude has not read. */
  const steps = useSteps(pr, me, stops, pane, looked, everything || (beta && !beside) || focused ? null : scrollTo);
  const canPick = !!running && !beta && !ruled && !draft && !!stops.length;
  /** Focus mode shows only the parts that Claude picked out. */
  const short = canPick && !whole && !changes;
  /** In the beta it shows only the place you are at, or the title before the first one. At the end all of the code is back. */
  const inRoom =
    focused && !!pr && !commit && (!find || find.log) && (stop ? steps.some((s) => s.id === here) : !begun);
  const only = inRoom && !whole;
  const canShorten = !!changes || canPick || inRoom;
  const guide = useMemo(() => {
    if (!pr || pr.author === me || commit || !(pr.reading || claudes || stops.length)) return [];
    const notes = (draft?.notes ?? []).filter((n) => !belongs(n, questions));
    // Those on the whole PR are shown above those on lines.
    return [...notes.filter((n) => !n.path), ...notes.filter((n) => n.path), ...steps].map(({ id, path }) => ({
      id,
      path,
    }));
  }, [pr, me, commit, claudes, draft, questions, stops, steps]);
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
  const foldAll = (paths: string[], shut: boolean) => {
    if (pr) setFolds((old) => ({ ...old, ...Object.fromEntries(paths.map((p) => [`${pr.key}|${p}`, shut])) }));
  };
  const latest = useRef(fold);
  latest.current = fold;
  // Never changes, because every file draws again for a new one.
  const onFold = useCallback((path: string) => latest.current(path), []);
  /** Shows the whole diff when the shorter one leaves this place out. */
  const reveal = (id: string, then: (found: boolean) => void = () => {}) => {
    showDiff();
    const look = (left: number) => {
      if (goTo(id)) return then(true);
      if (!since && !only && !short) return then(false);
      // The place you go to may still have to be lit.
      if (only && left) return requestAnimationFrame(() => look(left - 1));
      setWhole(true);
      onceDrawn(() => then(goTo(id)));
    };
    onceDrawn(() => look(20));
  };
  const goPlace = (id: string) => {
    const p = guide.find((x) => x.id === id);
    unfold(p?.path);
    if (focused) setWhole(false);
    setStop(id);
    // One about the whole PR stands only in the brief, and on the calm screen it has nothing there but its question.
    if (p?.path || placeOf(id)) reveal(id);
  };
  const hop = (by: 1 | -1) => {
    enter();
    if (only && !steps.length) return setBegun(true);
    const all = places.now();
    if (!all.length) return say('Every file here is folded');
    const i = all.indexOf(here);
    if (!everything && steps.length && by > 0) {
      if (stop === DECIDE) return say('That was the last one');
      if (i === all.length - 1) return setStop(DECIDE);
    }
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
  /** On from a place on the calm screen: to the next one you have not dealt with, or else to the decision. */
  const onward = (from: string, dealt: string[]) => {
    if (everything) return;
    const next = steps.slice(steps.findIndex((x) => x.id === from) + 1).find((x) => !dealt.includes(x.id));
    if (next) goPlace(next.id);
    else setStop(DECIDE);
  };
  /** `stay` is for a line that is new since your review, which stands beside that review too. */
  const jump = (path: string, at: number, stay = false) => {
    const i = pr?.files?.findIndex((f) => f.path === path) ?? -1;
    if (!pr?.files || i < 0) return;
    leave(pr.key);
    showDiff();
    if ((since && !stay) || only || (short && !document.getElementById(`f${i}`))) setWhole(true);
    if (pr.files[i]!.patch) unfold(path);
    onceDrawn(() => {
      const f = document.getElementById(`f${i}`);
      const row = f && at ? rowFrom(f, at) : null;
      if (row) row.id ||= `row${i}-${row.dataset.at}`;
      goTo(row?.id ?? `f${i}`);
    });
  };
  /** The file at the top of the code. None in the view of a commit, which numbers files of its own. */
  const fileHere = () => {
    const column = diff.current;
    if (!pr?.files || !column || commit) return;
    const top = column.getBoundingClientRect().top + 90;
    const all = [...column.querySelectorAll('.f')];
    const at = all.findLast((f) => f.getBoundingClientRect().top <= top) ?? all[0];
    return at && pr.files[Number(at.id.slice(1))]?.path;
  };
  const viewFile = () => {
    const path = fileHere();
    if (path) onViewed(path);
  };
  const showTake = () => {
    setTake(!take);
    turn('brief');
    if (!take) onceDrawn(() => document.getElementById('take')?.scrollIntoView({ block: 'start' }));
  };
  const reset = useCallback(() => {
    setTake(false);
    setWhole(false);
    setBegun(false);
  }, []);
  const nextUnread = useNextUnread(pr, { since, changes, steps, viewed }, (path, at) => jump(path, at, true));
  return {
    folds,
    unfold,
    onFold,
    foldAll,
    viewed,
    onViewed,
    fileHere,
    viewFile,
    whole,
    setWhole,
    flipWhole: () => setWhole((x) => !x),
    since,
    /** What the author changed since your review, also while the whole diff shows. */
    changes,
    sinceNote,
    /** Only the place you are at is lit. */
    only,
    /** Only the parts that Claude picked out. */
    short,
    canShorten,
    take,
    setTake,
    /** What to go through, one by one, and the one you are at. */
    steps,
    here,
    /** Nothing is left but to decide. The screen with everything on it has no such moment. */
    decides: stop === DECIDE || !steps.length,
    /** Goes to the decision first. True when it did. */
    toDecide: () => {
      // With the brief out of sight there would be nothing to see of it. The dark focus mode has not shown the code yet.
      if (everything || hidesBrief || (!steps.length && !only) || stop === DECIDE) return false;
      if (steps.length) setStop(DECIDE);
      else setBegun(true);
      return true;
    },
    onward,
    nextUnread,
    /** What you have seen until now, with what stands on the screen. Null while the files are on their way. */
    readNow: () => {
      if (!pr?.files) return null;
      if (!commit) lookNow(diff.current, pr);
      return readNow(pr, { since, changes, steps, viewed });
    },
    showTake,
    position: createElement(Position, { places, here }),
    reveal,
    goPlace,
    hop,
    jump,
    reset,
  };
}
