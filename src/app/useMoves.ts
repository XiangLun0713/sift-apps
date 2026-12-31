import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nowAt } from '../ai/page';
import { api, type PrRef } from '../api';
import type { CalmState } from '../calm/useCalm';
import { prefetchChecks } from '../ChecksList';
import { fetchDescription } from '../description';
import { type Focus, fromHere } from '../focus';
import type { HomeState } from '../home/useHome';
import { keyLabel } from '../keys';
import type { Spot } from '../links/address';
import { needsYou, opening, type Section, type View } from '../List';
import { called, keyOf, nameOf, type RawPr } from '../model';
import type { LayoutState } from '../panels/useLayout';
import type { Trail } from '../reading-aids/useTrail';
import { useSetting } from '../settings';
import { isPage, isRow, pageOf } from '../shell/slots';
import type { Shell } from '../shell/useShell';
import type { Notices } from './useNotices';
import type { Pane } from './usePane';
import type { PanelState } from './usePanel';
import type { QueueState } from './useQueue';
import type { Reading } from './useReading';
import type { RemarkState } from './useRemarks';
import type { Rows } from './useRows';
import { onceDrawn, type Scroll } from './useScroll';
import type { Threads } from './useThreads';

/** Said for what focus mode puts away. */
export const ONLY_THIS = () => `Focus mode is for this PR alone. ${keyLabel('close')} leaves it.`;

export type Moves = ReturnType<typeof useMoves>;
/** Going from one PR to the next: with the keys, in focus mode, after a decision, or from a link. */
export function useMoves(
  { queue, status, items, mine, asked, wanted, doneNow, ready, guest, setGuest }: QueueState,
  rows: Rows,
  { on: atHome, stays, setStays, setLast: setLeft, first, greets }: HomeState,
  { walk, forget }: Shell,
  { lay }: LayoutState,
  { beta, focused }: CalmState,
  { diff, placeNow, goBack, toTop }: Scroll,
  { reset: resetPane }: Pane,
  { leave, cursor, pick }: Trail,
  { reset: resetReading }: Reading,
  { known, fetchTalk }: RemarkState,
  { setReply }: Threads,
  { setPanel }: PanelState,
  { say, takeBack }: Notices,
) {
  const { view, setView, selected, setSelected, setFocus, running, ids, shown, every, only, reveal } = rows;
  /** The settings page you were on last. */
  const [last, setLast] = useSetting('page', pageOf('allowed', 'repositories'));
  const select = useCallback(
    (id: string) => {
      leave(id);
      reveal(id);
      setSelected(id);
      if (isPage(id)) {
        // The PR behind the page keeps its log, its commit and the reply you are writing.
        setLast(id);
        return toTop();
      }
      setStays(false);
      setReply(null);
      resetReading();
      resetPane();
      forget();
    },
    [leave, reveal, setSelected, setLast, toTop, setReply, resetReading, resetPane, forget, setStays],
  );
  // Before the list shows. Any later, and it would take you away from what you pressed in between.
  useLayoutEffect(() => {
    if (selected || stays || !ready) return;
    if (greets()) return setStays(true);
    if (ids[0]) select(ids.find((i) => !i.startsWith('stack:')) ?? ids[0]);
  }, [selected, stays, ids, ready, select, greets, setStays]);
  useEffect(() => {
    document.querySelector('#rows [aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row to show is the one just selected
  }, [selected]);
  // Ready before you ask: this PR's description even when folded, and all the slow parts of the next one.
  useEffect(() => {
    const after = ids[ids.indexOf(selected ?? '') + 1];
    const next = after?.startsWith('stack:') ? items.find((i) => `stack:${i.id}` === after)?.prs[0]?.key : after;
    const raws = [selected, next].map((k) => wanted.find((r) => keyOf(r) === k)).filter((r) => r !== undefined);
    void (async () => {
      for (const r of raws) await fetchDescription(r).catch(() => {});
    })();
    const ahead = raws[1];
    if (!ahead) return;
    const t = setTimeout(() => {
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each PR you go to, not for every news about the list
      if (!known(keyOf(ahead))) void fetchTalk(ahead);
      prefetchChecks(ahead);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [selected]);

  const goFocus = (f: Focus) => {
    setFocus(f);
    const key = f.set[f.at];
    if (key) select(key);
  };
  /** Asks how long you have. In the beta it starts at once, on the PR in front of you. */
  const startFocus = () => {
    setPanel(null);
    if (!beta) return setFocus('asking');
    const order = shown
      .filter(needsYou)
      .flatMap((s) => s.items)
      .flatMap((i) => i.prs.map((p) => p.key));
    const set = fromHere(order, rows.pr?.key, doneNow);
    if (!set.length) return say('Nothing here needs your review now');
    lay(false);
    // On the PR you are on, your place in it stays.
    if (set[0] === selected) return setFocus({ set, at: 0 });
    goFocus({ set, at: 0 });
  };
  const leaveFocus = () => setFocus(null);
  const step = (by: 1 | -1) => {
    if (running) {
      if (running.at + by < 0) return say('This is the first one');
      if (running.at < running.set.length) goFocus({ ...running, at: running.at + by });
      return;
    }
    const all = walk.current;
    const next = all[Math.max(0, Math.min(all.length - 1, all.indexOf(selected ?? '') + by))];
    if (next) select(next);
  };
  /** That was the last one, so no PR stays open behind you. Undo opens it again. */
  const finish = () => {
    setFocus(null);
    setLeft(null);
    before.current = null;
    setStays(true);
    setSelected(null);
    // The next ⏎ is not for the button you decided with.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  /** On to the next PR that needs you, once this one is decided. After the last one it is the end. It never goes to one that is `gone`. */
  const advance = (from: string, gone = [from]) => {
    if (!running && view !== 'queue') return;
    const nextIn = (list: Section[]) => {
      const order = list.flatMap((s) => s.items).flatMap((i) => i.prs.map((p) => p.key));
      const i = order.indexOf(from);
      return [...order.slice(i + 1), ...order.slice(0, Math.max(0, i))].find((k) => !doneNow[k] && !gone.includes(k));
    };
    // After the last one of the group you chose, it goes on with the rest of your queue.
    const next = (only && !running ? nextIn(shown) : undefined) ?? nextIn(every.filter(needsYou));
    if (!next) return finish();
    if (running) return goFocus({ ...running, at: running.at + 1 });
    select(next);
  };
  /** On from PRs that have just left the list, and out of the set of focus mode. */
  const moveOff = (keys: string[]) => {
    if (!running) return advance(keys.at(-1)!, keys);
    const left = (k: string) => !keys.includes(k);
    const set = running.set.filter(left);
    if (!set.length) return finish();
    setSelected(null);
    goFocus({ set, at: running.set.slice(0, running.at).filter(left).length });
  };
  const show = (v: View) => {
    setFocus(null);
    setView(v);
    setStays(false);
    setSelected(null);
    // In a narrow window the list is only a strip until you ask for it.
    lay(true);
  };
  /** Where you were when you opened a settings page: the PR, the place in it, and focus mode. */
  const before = useRef<{ id: string; focus: Focus | null; back(): void } | null>(null);
  /** What the cursor goes to on a page: one setting, or else the name of the page. `n` goes up each time. */
  const [aim, setAim] = useState({ setting: '', n: 0 });
  /** Keeps where you are now, so that you can come back to it. */
  const remember = () => {
    const [place, line, brief] = [placeNow(), cursor, document.getElementById('brief')?.scrollTop ?? 0];
    const back = () => {
      if (diff.current) goBack(place);
      document.getElementById('brief')?.scrollTo(0, brief);
      if (line) pick(line);
    };
    before.current = selected ? { id: selected, focus: running, back } : null;
  };
  /** Home, from a PR. Nothing in the PR is lost: its place, and the reply you are writing, are there when you go on. */
  const goHome = () => {
    if (!selected) return;
    remember();
    setLeft(selected);
    setStays(true);
    setSelected(null);
    // The next ⏎ is for Home, and not for the row you pressed before.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  /** Opens the one that Home names. */
  const openFirst = () => {
    if (!atHome || !first) return;
    const { id, group, on } = first;
    setView('queue');
    if (rows.fitted && !rows.fitted.set.includes(first.pr.key)) rows.fit(null);
    rows.setOpen((o) => (group === 'all' ? o : opening(o, group)));
    reveal(id);
    const was = before.current;
    if (!on || was?.id !== id) return select(id);
    setStays(false);
    setSelected(id);
    onceDrawn(was.back);
  };
  const openPage = (id: string, setting = '') => {
    if (!isPage(selected)) remember();
    setPanel(null);
    setFocus(null);
    select(id);
    setAim((o) => ({ setting, n: o.n + 1 }));
  };
  const openSettings = () => {
    if (focused) return say(ONLY_THIS());
    openPage(isPage(selected) ? selected! : nowAt(last));
  };
  const leavePage = () => {
    const was = before.current;
    const key = was?.id;
    const listed = [...items, ...mine].some((i) => `stack:${i.id}` === key || i.prs.some((p) => p.key === key));
    if (!was || !(listed || isRow(was.id) || (guest && keyOf(guest) === key))) return setSelected(null);
    setFocus(was.focus);
    setSelected(was.id);
    onceDrawn(was.back);
  };
  const latest = useRef(openSettings);
  latest.current = openSettings;
  // The menu of macOS has Settings too, and takes ⌘, before this window hears of it.
  useEffect(() => {
    const off = listen('settings', () => latest.current());
    return () => void off.then((f) => f());
  }, []);
  /** The PR of the last link, and the place in it. `n` goes up each time, so the same link works twice. */
  const [target, setTarget] = useState<{ key: string; spot: Spot | null; n: number } | null>(null);
  /** With `seen`, what is known of a PR shows at once, and what GitHub says now takes its place. */
  const openRef = (ref: PrRef, spot: Spot | null = null, seen?: RawPr) => {
    if (!queue) return;
    // A link may write a name in other letters than GitHub does.
    const typed = nameOf(ref.owner, ref.repo, ref.number).toLowerCase();
    const own = mine.find((i) => i.id.toLowerCase() === typed)?.id;
    const known = own ?? asked.map(keyOf).find((k) => k.toLowerCase() === typed);
    const go = (key: string) => {
      setTarget((o) => ({ key, spot, n: (o?.n ?? 0) + 1 }));
      select(key);
    };
    setFocus(null);
    setView(own ? 'mine' : 'queue');
    // It has to be in the list, also when it is not among what fits in your time.
    if (!known || !rows.fitted?.set.includes(known)) rows.fit(null);
    if (known) return go(known);
    if (seen) {
      setGuest(seen);
      go(keyOf(seen));
    }
    // GitHub takes a moment, and nothing else would answer the press.
    const opening = `Opening ${called(nameOf(ref.owner, ref.repo, ref.number))}`;
    if (!seen) say(opening);
    api.one(ref).then((r) => {
      if (!r) return say('GitHub does not know this PR');
      if (seen) return setGuest((o) => (o && keyOf(o) === keyOf(r) ? r : o));
      takeBack(opening);
      setGuest(r);
      go(keyOf(r));
    }, say);
  };
  // A link or an alert asked for this PR. It may not be in the queue. Each one is followed once.
  const followed = useRef(0);
  useEffect(() => {
    const ref = status?.opened;
    if (!ref || !queue || followed.current === status.opens) return;
    followed.current = status.opens;
    openRef(ref, status.spot);
  });
  return {
    select,
    step,
    goFocus,
    startFocus,
    leaveFocus,
    goHome,
    openFirst,
    advance,
    moveOff,
    show,
    openPage,
    openSettings,
    leavePage,
    aim,
    openRef,
    target,
  };
}
