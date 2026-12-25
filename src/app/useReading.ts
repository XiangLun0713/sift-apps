import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { isShut } from '../Diff';
import { reviewedAt, toSince } from '../since';
import { undecided } from '../talk';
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
  { drafts }: Drafts,
  pane: Pane,
  { diff, goTo }: Scroll,
  { say }: Notices,
) {
  const { stop, setStop, log, commit, wholeLog, arrived, showDiff } = pane;
  const draft = pr && drafts[pr.key];
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [places, setPlaces] = useState<string[]>([]);
  const [whole, setWhole] = useState(false);
  const [take, setTake] = useState(false);
  const { viewed, onViewed } = useViewed(pr, say, setFolds);

  const reviewed = pr && reviewedAt(pr.raw, me);
  const past = pr && reviewed ? pasts[`past:${pr.key}@${reviewed}`] : null;
  const changes = useMemo(() => (past && pr?.files ? toSince(past, pr.files) : null), [past, pr?.files]);
  // A note on the old side has no place beside the version you reviewed.
  const since = whole || draft?.notes.some((n) => n.side === 'LEFT') ? null : changes;
  const only = !!running && !whole && !changes && !draft && !!pr?.reading?.places.length;
  const canShorten = !!changes || (!!running && !draft && !!pr?.reading?.places.length);
  /** What the diff says about your last review when it cannot start from there. */
  const sinceNote =
    past === undefined
      ? 'Finding what changed since your review'
      : reviewed && !past
        ? 'GitHub no longer has the version you reviewed'
        : '';

  const noteCount = draft?.notes.length ?? 0;
  const claudes = undecided(draft).length;
  /** Straight down the panel: the comments of your draft, "What to read", then the code Claude has not read. */
  const guide = useMemo(() => {
    if (!pr || pr.author === me || log || commit || !(pr.reading || claudes)) return [];
    const notes = draft?.notes ?? [];
    const missing = new Set(pr.reading?.unread.filter((u) => u.code).map((u) => u.path));
    return [
      // Those on the whole PR are shown above those on lines.
      ...notes.filter((n) => !n.path),
      ...notes.filter((n) => n.path),
      ...(pr.reading?.places ?? []),
      ...(pr.files ?? []).flatMap((f, n) => (missing.has(f.path) ? [{ id: `unread${n}`, path: f.path }] : [])),
    ].map(({ id, path }) => ({ id, path }));
  }, [pr, me, log, commit, claudes, draft]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the places are read from the page, so everything that redraws it counts
  useLayoutEffect(() => {
    if (guide.length) return setPlaces(guide.map((g) => g.id));
    // Without a list every change is a stop, in the order they are on screen.
    const guided = !commit && !!log;
    setPlaces(
      [
        ...document.querySelectorAll(`#brief .card, ${guided ? '#diff [data-stop]' : '#diff [data-stop], #diff .hs'}`),
      ].map((e) => e.id),
    );
  }, [guide, pr, folds, viewed, noteCount, claudes, focus, whole, since, log, commit, wholeLog, arrived]);

  const unfold = (path: string | null | undefined) => {
    if (pr && path) setFolds((old) => ({ ...old, [`${pr.key}|${path}`]: false }));
  };
  const onFold = useCallback(
    (path: string) => {
      const f = pr?.files?.find((x) => x.path === path);
      if (pr && f)
        setFolds((old) => ({
          ...old,
          [`${pr.key}|${path}`]: !isShut(pr, f, old, viewed, !!since, !!draft?.notes.some((n) => n.path === path)),
        }));
    },
    [pr, viewed, since, draft],
  );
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
    const p = guide.find((x) => x.id === id) ?? pr?.reading?.places.find((x) => x.id === id);
    unfold(p?.path);
    setStop(id);
    reveal(id);
  };
  const hop = (by: 1 | -1) => {
    const all = places;
    if (!all.length) return say(log ? 'No line here is marked as an error' : 'Every file here is folded');
    const i = all.indexOf(stop);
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
  /** `to` is how far down the patch, from 0 to 1, or one line of it. */
  const jump = (path: string, to: number | { line: number; side: 'LEFT' | 'RIGHT' }) => {
    const i = pr?.files?.findIndex((f) => f.path === path) ?? -1;
    if (!pr?.files || i < 0) return;
    showDiff();
    if (since || (only && !document.getElementById(`f${i}`))) setWhole(true);
    if (pr.files[i]!.patch) unfold(path);
    onceDrawn(() => {
      const f = document.getElementById(`f${i}`);
      const row =
        typeof to === 'object'
          ? f?.querySelector(`[data-side=${to.side}][data-line="${to.line}"]`)?.closest<HTMLElement>('.l2')
          : to
            ? [...(f?.querySelectorAll<HTMLElement>('.l2') ?? [])].find((e) => Number(e.dataset.at) >= to)
            : null;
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
    sinceNote,
    only,
    canShorten,
    take,
    setTake,
    showTake,
    position: `${places.indexOf(stop) + 1} of ${places.length}`,
    reveal,
    goPlace,
    hop,
    jump,
    reset,
  };
}
