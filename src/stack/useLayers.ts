import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { usePasts } from '../app/useFiles';
import type { PanelState } from '../app/usePanel';
import { useReview } from '../app/useReview';
import type { Sift } from '../app/useSift';
import { partsOf, readOf } from '../calm/progress';
import { APART, stackCovers, stackLevel } from '../critical/StackCritical';
import { judge } from '../critical/useCritical';
import { useOneColumn } from '../diff/oneColumn';
import { sheetOf } from '../feature';
import { changesKey, fileKey, keyOf, type Pr, type RawPr } from '../model';
import { seenIn, seenVersion, subscribe } from '../questions/seen';
import { type Line, look, stayedNow, useStay } from '../questions/useSeen';
import { markedLines } from '../several/pick';
import { useHold } from '../shell/useHold';
import { reviewedAt, toSince } from '../since';
import type { Side } from '../talk';
import { isBehind, type Light, type Read, readBefore, toLights, youSaid } from './fresh';
import { rowKey, type Stop, type Target, toLaid } from './rows';
import { lookAt } from './seenRows';
import { tieNote, tiesOf, tieWords } from './ties';
import { useAsked, useDoubts } from './useDoubts';
import { useNotes } from './useNotes';
import type { useRebase } from './useRebase';
import type { StackState } from './useStack';

/** Whether you marked words in the code. */
const isMarked = () => {
  const marked = getSelection();
  return !!marked && !marked.isCollapsed && !!marked.anchorNode?.parentElement?.closest('#diff .f');
};
const NO_PRS: RawPr[] = [];
const NOTHING = () => {};
export const SHEET = sheetOf('stack');
type Asks = 'approve' | 'send';

/** The PRs of the stack one by one: their places, what you say about each, and the one you decide about now. */
export function useLayers(sift: Sift, own: StackState) {
  const { queue, pane, scroll, notices, sheet, reading } = sift;
  const { say } = notices;
  const { layers, change, reads } = own;
  const { build, me, done } = queue;
  const raws = useMemo(() => layers.map((l) => l.pr), [layers]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `change` comes with the files
  const files = useMemo(() => raws.map((r) => own.filesOf(r)), [raws, change]);
  const prs = useMemo<Pr[]>(() => {
    if (!change) return [];
    const by = Object.fromEntries(raws.map((r, n) => [changesKey(r), files[n]!]));
    // One by one, because `build` ties the PRs it gets to each other.
    return raws.map((r) => build([r], by)[0]!);
  }, [raws, files, change, build]);

  const wanted = useMemo(
    () => (reads ? raws.filter((r) => !queue.wanted.some((w) => fileKey(w) === fileKey(r))) : NO_PRS),
    [reads, raws, queue.wanted],
  );
  const others = usePasts(wanted, me);
  const changes = useMemo(
    () =>
      raws.map((r, n) => {
        const key = `past:${keyOf(r)}@${reviewedAt(r, me)}`;
        const past = reviewedAt(r, me) ? (queue.pasts[key] ?? others[key]) : null;
        return past ? toSince(past, files[n]!) : null;
      }),
    [raws, files, me, queue.pasts, others],
  );
  const said = useMemo(() => raws.map((r) => youSaid(r, done[fileKey(r)])), [raws, done]);
  const before = useMemo(
    () => raws.map((r, n): Read => readBefore(r, changes[n]!, done[fileKey(r)])),
    [raws, changes, done],
  );

  const one = useOneColumn();
  const laid = useMemo(() => (change ? toLaid(change, files, one) : undefined), [change, files, one]);
  const rules = sift.critical.rules;
  const lights = useMemo(() => {
    if (!laid) return [];
    const marks = files.map(
      (f) =>
        new Map(
          judge(f, rules).said.pieces.flatMap((p) =>
            p.place === 'show' ? p.lines.map((l) => [`${p.path} ${l.at}`, p.why] as const) : [],
          ),
        ),
    );
    const why = (s: Stop) => s.at.map((p) => marks[p.from]?.get(`${p.path} ${p.was}`)).find(Boolean) ?? '';
    return toLights(laid, before, why);
  }, [laid, files, rules, before]);
  useSyncExternalStore(subscribe, seenVersion);
  const isOut = (l: Light) => l.lines.every((s) => seenIn(fileKey(raws[s.layer]!), s.path).has(s.name));

  /** What you folded or opened by hand: files, and the longer runs of lines that a later PR changes. */
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const open = (id: string) => setShut((o) => (o[id] === false ? o : { ...o, [id]: false }));
  const fileOf = (row: string) => row.slice(0, row.indexOf('-'));
  /** Goes to a row, and opens what it is in. */
  const covers = !!change && stackCovers(sift.critical.first, layers, own.filesOf);
  const isAll = !covers || stackLevel(sift.critical.first, layers) === 'all';
  const goRow = (id: string | undefined, to = id, stop = id) => {
    // With the critical code first, the rows of the whole are not on the page.
    if (!isAll) sift.critical.first.choose(raws, 'all');
    if (id) {
      open(fileOf(id));
      open(id);
    }
    if (!to || !stop) return;
    pane.setStop(stop);
    requestAnimationFrame(() => requestAnimationFrame(() => scroll.goTo(to)));
  };
  const goLine = (layer: number, path: string, side: Side, line: number) => {
    const at = laid?.rows.get(rowKey(layer, path, side, line));
    if (at) goRow(at.row, at.at);
    return !!at;
  };
  /** The last place you went to, from where you go on after a question or a comment. */
  const place = useRef('');
  if (lights.some((l) => l.id === pane.stop)) place.current = pane.stop;
  const at = lights.findIndex((l) => l.id === place.current);
  const hop = (by: 1 | -1) => {
    if (!lights.length)
      return say(
        before.every((b) => b === 'all')
          ? 'Nothing here is new since your reviews'
          : 'There is no line to go to here. Open the files to see what changed.',
      );
    const next = (at < 0 ? (by > 0 ? 0 : lights.length - 1) : at + by + lights.length) % lights.length;
    goRow(lights[next]!.id);
    if (at >= 0 && (next - at) * by <= 0)
      say(by > 0 ? 'That was the last one. Back to the first.' : 'Back to the last one');
  };

  const behind = useMemo(() => raws.map((r) => isBehind(r, queue.wanted)), [raws, queue.wanted]);
  /** Answered just now. It can still be undone. */
  const sent = raws.map((r) => !!done[fileKey(r)]);
  const notes = useNotes(sift, prs, files, laid, behind, sent, open);
  /** Whether you said this about the code as it is now. */
  const holds = (n: number) => !!said[n] && !behind[n];

  // The files of the whole draw again for a new one, so these stay the same.
  const latest = useRef({ goLine: own.goLine, put: notes.put });
  latest.current = { goLine: own.goLine, put: notes.put };
  const onGo = useCallback<StackState['goLine']>((place) => latest.current.goLine(place), []);
  const onPut = useCallback((at: Target) => latest.current.put(at), []);

  /** Each lower PR with the higher ones that change its lines again, unless you took them apart. */
  const [apart, setApart] = useState<Record<string, boolean>>({});
  const ties = useMemo(() => (change ? tiesOf(change) : new Map<number, Map<number, number>>()), [change]);
  const tieKey = (low: number) => fileKey(raws[low]!);
  const tiedTo = (low: number) =>
    apart[tieKey(low)]
      ? []
      : [...(ties.get(low)?.keys() ?? [])].filter((n) => said[n] !== 'Approved' || behind[n]).sort((a, b) => a - b);
  const numbers = (low: number) => tiedTo(low).map((n) => raws[n]!.number);

  /** The one you picked in this stack, or else the lowest that still waits for you. */
  const [picked, setPicked] = useState<{ key?: string; of?: RawPr }>({});
  const from = own.opened;
  const waits = prs.findIndex((p, n) => !p.own && !holds(n));
  const chosen = from?.raw === picked.of ? prs.findIndex((p) => p.key === picked.key) : -1;
  const now = chosen < 0 ? waits : chosen;
  const pr = reads ? prs[now] : undefined;
  const tied = pr ? numbers(now) : [];

  const [mode, setMode] = useState<Asks>('approve');
  const asks = useRef<Asks>('approve');
  const { setPanel } = sheet;
  // The same one each time, because a question closes when what it was asked with changes.
  const setAsk = useCallback<PanelState['setPanel']>(
    (next) => {
      const inHere = (p: PanelState['panel']) => (p === SHEET ? asks.current : p);
      // Asked of what is open, it only ever closes it.
      if (typeof next === 'function') return setPanel((was) => (next(inHere(was)) === inHere(was) ? was : null));
      if (next !== 'approve' && next !== 'send') return setPanel(next);
      asks.current = next;
      setMode(next);
      setPanel(SHEET);
    },
    [setPanel],
  );
  const mapped = { panel: sheet.panel === SHEET ? mode : sheet.panel, setPanel: setAsk };
  // The words that go along are part of the draft, so its sheet shows them as they are sent.
  const draft = pr && sift.drafts.drafts[pr.key];
  const full =
    draft?.verdict === 'APPROVE' && tied.length ? { ...draft, notes: [...draft.notes, tieNote(tied)] } : draft;
  const newest = useRef(own.backTo);
  newest.current = own.backTo;
  const asked = useAsked(sift, pr);
  const review = useReview(
    sift.config,
    { mine: queue.mine, doneNow: pr && sent[now] ? { [pr.key]: said[now]! } : {}, setDone: queue.setDone },
    { pr, setView: NOTHING, setFocus: NOTHING },
    { turn: NOTHING },
    { ...sift.drafts, drafts: pr && full ? { [pr.key]: full } : {} },
    { setStop: NOTHING },
    asked,
    { reveal: NOTHING, unfold: NOTHING },
    // Nothing goes out on code that you know to be old. What you answered before needs no second answer, unless you wrote
    // something more. It is refused in here, because every way to approve comes by here.
    { own: !!pr?.own || !!behind[now] || (holds(now) && !draft) },
    {
      // Undo brings you back to the stack you were in, with that PR in front, also from another stack.
      select: (key) => {
        setPicked({ key, of: from?.raw });
        if (from) newest.current(from);
      },
      advance: () => setPicked({}),
    },
    mapped,
    notices,
    sift.guess,
    sift.ending,
  );
  const since = pr ? changes[now]! : null;
  const seen = { since: null, changes: since, steps: [], viewed: reading.viewed };
  const inView = (d: HTMLElement): Line[] => {
    if (!laid) return [];
    if (d.querySelector('[data-row][id^=w],[data-row][id^=u]')) return lookAt(d, laid, raws);
    // With the critical code first, each PR has its own files.
    return look(d, (i) => {
      const [p, f] = [prs[Math.floor(i / APART)], i % APART];
      return p?.files?.[f] ? { of: fileKey(p.raw), path: p.files[f].path } : undefined;
    });
  };
  useStay(scroll.diff, reads && laid, inView);
  const readNow = (first = true) => {
    if (!pr) return null;
    if (first) stayedNow(scroll.diff.current, inView);
    return readOf(pr, partsOf(pr, seen), reading.viewed);
  };
  const nextUnread = () => {
    for (const [path, lines] of readNow(false)?.left ?? [])
      for (const name of lines) {
        const [, side, line] = /^(LEFT|RIGHT)(\d+)$/.exec(name) ?? [];
        if (side && goLine(now, path, side as Side, Number(line))) return true;
      }
    return false;
  };
  const goFile = (path: string) => {
    const f = laid?.files.find((x) => x.file.pieces.some((p) => p.layers.includes(now)) && x.file.path === path);
    if (f) requestAnimationFrame(() => scroll.goTo(f.id));
  };
  /** The lines you guard and what your scripts look for, each shown once in place of approving, as on the PR itself. */
  const shown = useRef(new Set<string>());
  const stopped = () => {
    if (!pr) return false;
    const first = (id: string) => {
      const name = `${id} ${fileKey(pr.raw)}`;
      return !shown.current.has(name) && !!shown.current.add(name);
    };
    const guard = sift.guards.hits(pr).find((h) => first(h.guard.id));
    if (guard) {
      if (guard.line) goLine(now, guard.path, 'LEFT', guard.line);
      say(`#${pr.n} may change a line you guard, in ${guard.path}. Look at it, then approve again.`);
      return true;
    }
    const found = sift.scripts
      .foundIn(pr)
      .find((f) => !draft?.notes.some((n) => n.text.trim() === f.script.say) && first(f.script.id));
    if (!found) return false;
    goLine(now, found.path, 'RIGHT', found.line);
    say(`Your script found “${found.script.find}” in #${pr.n}. Look at it, then approve again.`);
    return true;
  };
  const words = tied.length ? tieWords(tied) : '';
  /** With the critical code first, each PR has files of its own, whose names on the page say which PR they are of. */
  const fileAt = (id: string) => {
    const i = Number(id.slice(1));
    const layer = Math.floor(i / APART);
    return [layer, files[layer]?.[i % APART]?.path] as const;
  };
  /** On the lines you marked, or else about the whole of the PR you decide about now. */
  const comment = () => {
    const picked = markedLines();
    if (picked && !isAll) {
      const [layer, path] = fileAt(picked.file.id);
      if (path) return void notes.addIn(layer, path, picked.to, picked.side, { from: picked.from });
    }
    const f = picked && laid?.files.find((x) => x.id === picked.file.id);
    if (picked && f?.pieces.length === 1)
      return notes.add(f.pieces[0]!.id, picked.to, picked.side, { from: picked.from });
    // You mean those words, and nothing else may take the comment.
    if (isMarked()) return say('Press the number of a line to comment on it');
    if (answers.own()) return;
    if (!pr) return;
    if (sift.layout.hidesCode) sift.layout.turn('code');
    const id = notes.put({ layer: now, path: null });
    // It stands above the code, which can be far from where you are.
    if (id) requestAnimationFrame(() => requestAnimationFrame(() => scroll.goTo(id)));
  };
  const doubts = useDoubts(sift, asked, review, now, laid, (id, row) => goRow(row, id, id));
  const { answers } = doubts;
  const hold = useHold(
    { ...sift.rows, pr },
    sift.layout,
    { ...review, approve: (again) => review.approve(again, tied.length ? [tieNote(tied)] : []) },
    answers,
    { ...reading, readNow, nextUnread, jump: goFile, only: false, toDecide: () => false },
    stopped,
    { ...sift.critical, unopened: 0, missing: 0, waits: false, openAll: () => null },
    { ...sheet, ...mapped },
    notices,
  );
  const { setStop } = pane;
  const front = useRef<string>(undefined);
  // The questions of each PR have the same names, so the one you were at would be one of the next PR, never gone to.
  useEffect(() => {
    if (!pr || front.current === pr.key) return;
    if (front.current) setStop((s) => (lights.some((l) => l.id === s) ? s : ''));
    front.current = pr.key;
  }, [pr, lights, setStop]);

  /** Sift as the parts of a single PR see it, with the PR you decide about now. */
  const alone: Sift = {
    ...sift,
    rows: { ...sift.rows, pr, selected: pr?.key ?? null },
    review: { ...review, goNote: () => pr && own.goLayer(pr.key) },
    hold,
    sheet: { ...sheet, ...mapped },
    reading: { ...reading, since: null, changes: since, steps: [], goPlace: doubts.goPlace },
    questions: asked,
    answers,
    drafting: { ...sift.drafting, now: undefined },
  };
  return {
    prs,
    files,
    laid,
    lights,
    isOut,
    before,
    said,
    behind,
    /** The place you are at, and how many there are. */
    position: `${at + 1} of ${lights.length}`,
    hop,
    goRow,
    shut,
    setShut,
    notes,
    doubts,
    ties,
    numbers,
    isApart: (low: number) => !!apart[tieKey(low)],
    setApart: (low: number, to: boolean) => setApart((o) => ({ ...o, [tieKey(low)]: to })),
    now: pr ? now : -1,
    covers,
    isAll,
    onGo,
    onPut,
    comment,
    pick: (n: number) => setPicked({ key: prs[n]?.key, of: from?.raw }),
    /** What the approval says by itself. Empty when it stands alone. */
    words,
    review,
    alone,
    mode,
  };
}
export type Layers = ReturnType<typeof useLayers>;
export type Own = StackState & { by: Layers; rebase: ReturnType<typeof useRebase> };
