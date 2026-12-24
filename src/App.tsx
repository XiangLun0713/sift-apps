import { listen } from '@tauri-apps/api/event';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  type Behind,
  type Commit,
  type Extra,
  type Plan,
  type PrRef,
  type Queue,
  type Reaction,
  type Remark,
  refOf,
  type Status,
} from './api';
import { Bars } from './Bars';
import { Analysing, Brief, StackBrief, StackMap } from './Brief';
import { CiFact, prefetchChecks, useChecks } from './ChecksList';
import { Commits, Files, useCommits } from './Contents';
import type { Check } from './checks';
import { type Config, rulesOf } from './config';
import { CommitView, Diff, isShut, type Spot } from './Diff';
import { fetchDescription } from './description';
import { EditPanel } from './EditPanel';
import { Find } from './Find';
import { FocusBar, FocusEnd, FocusStart } from './FocusBar';
import type { Focus } from './focus';
import { Grip } from './Grip';
import { FocusIcon, GearIcon, KeysIcon, SearchIcon, SyncIcon } from './Icons';
import { isStack, List, OPEN_AT_FIRST, rowIds, sections, type View } from './List';
import { LogView } from './LogView';
import { type Person, used } from './mention';
import {
  ACTIVE,
  blockers,
  type ChangedFile,
  called,
  type Item,
  keyOf,
  link,
  merging,
  mineGroupOf,
  nameOf,
  type Pr,
  type RawPr,
  SORTS,
  type Sort,
  toItems,
  toPr,
} from './model';
import { OwnPanel } from './OwnPanel';
import { type Command, Help, Palette } from './Palette';
import { BotRemarks, Remarks, type Saying } from './Remarks';
import { Preview, ReviewList, VERDICTS } from './ReviewPanel';
import { needsSecondRead, type RawBrief, type StackSaid, stackQuestion } from './reading';
import { lessons, restand, suggested, toAsk, toNotes } from './review';
import { Settings } from './SettingsPanel';
import { useSetting } from './settings';
import { reviewedAt, toSince } from './since';
import { nextMorning, type Snoozes, settle, tidy, untilWords, whenWords } from './snooze';
import {
  type Draft,
  type Note,
  type Reply,
  TalkContext,
  toReview,
  undecided,
  useOutbox,
  type Verdict,
  written,
} from './talk';
import { Update } from './Update';
import { syncedWords } from './when';

const fileKey = (r: RawPr) => `${keyOf(r)}@${r.headRefOid}`;
/** How far along each step of a draft is. The two reads take nearly all of the time. */
const STEPS: Record<string, number> = {
  'Getting the code': 0.06,
  'Reading the code': 0.14,
  'Checking each finding': 0.6,
  'Writing in your tone': 0.92,
  'Getting the new code': 0.1,
  'Checking your draft again': 0.3,
};
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

const NO_EXTRAS: Extra[] = [];
type AppProps = { config: Config; onConfig(next: Config): Promise<void> };
export function App({ config, onConfig }: AppProps) {
  const ai = config.reading !== 'off';
  const rules = useMemo(() => rulesOf(config), [config]);
  const [queue, setQueue] = useState<Queue>();
  const [status, setStatus] = useState<Status>();
  const [files, setFiles] = useState<Record<string, ChangedFile[]>>({});
  /** The files of a PR as you reviewed them. Null when GitHub no longer has them. */
  const [pasts, setPasts] = useState<Record<string, ChangedFile[] | null>>({});
  const [guest, setGuest] = useState<RawPr>();
  const [view, setView] = useState<View>('queue');
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useSetting('open2', OPEN_AT_FIRST);
  const [sorts, setSorts] = useSetting<Record<View, Sort>>('sort', { queue: 'suggested', mine: 'suggested' });
  const [flats, setFlats] = useSetting<Record<View, boolean>>('flat', { queue: false, mine: false });
  const [text, setText] = useSetting('text', 13);
  const [code, setCode] = useSetting('code', 12);
  const [list, setList] = useSetting('list', true);
  const [widths, setWidths] = useSetting('widths', { list: 300, brief: 450 });
  const [theme, setTheme] = useSetting<'dark' | 'light'>('theme', 'dark');
  const [description, setDescription] = useSetting('description', false);
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [viewed, setViewed] = useState<Record<string, boolean>>({});
  const [stop, setStop] = useState('');
  const [places, setPlaces] = useState<string[]>([]);
  const [panel, setPanel] = useState<'settings' | 'search' | 'help' | 'preview' | 'own' | 'snooze' | 'edit' | null>(
    null,
  );
  const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useSetting<Record<string, Draft>>('drafts', {});
  const [done, setDone] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Reply | null>(null);
  const [replies, setReplies] = useState<Record<string, string[]>>({});
  const [resolved, setResolved] = useState<string[]>([]);
  /** PRs that Claude is drafting right now, with the step it is on. */
  const [drafting, setDrafting] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState<Focus | 'asking' | null>(null);
  /** The search in the diff: what you typed, and a count that brings the cursor back. Null when closed. */
  const [find, setFind] = useState<{ query: string; again: number } | null>(null);
  const findStep = useRef<(by: 1 | -1) => void>(() => {});
  const [whole, setWhole] = useState(false);
  /** The check whose log is in place of the diff. */
  const [log, setLog] = useState<Check | null>(null);
  /** The commit that is in place of the diff. */
  const [commit, setCommit] = useState<Commit | null>(null);
  const [commitsOpen, setCommitsOpen] = useState(false);
  const [wholeLog, setWholeLog] = useState(false);
  const [logReady, setLogReady] = useState(0);
  /** The file at the top of the diff before a log took its place, and how far down it was. */
  const before = useRef({ id: '', off: 0 });
  const [take, setTake] = useState(false);
  const [guestBrief, setGuestBrief] = useState<Record<string, RawBrief>>({});
  const [stacks, setStacks] = useState<Record<string, StackSaid>>({});
  const [problem, setProblem] = useState('');
  /** What you just did to a PR of yours, until GitHub shows it. */
  const [acted, setActed] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<{ key: string; plan?: Plan; error: string; method: string }>();
  const outbox = useOutbox(setProblem);
  const diff = useRef<HTMLElement>(null);
  const asking = useRef(new Set<string>());
  const followed = useRef(0);

  const say = useCallback((m: unknown) => setMessage(String(m)), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(t);
  }, [message]);

  useEffect(() => {
    const load = () => {
      api.queue().then(setQueue, say);
      api.status().then(setStatus, say);
    };
    load();
    const offs = [
      listen('changed', load),
      listen('status', () => {
        api.status().then(setStatus, say);
      }),
      listen('settings', () => setPanel('settings')),
      listen<string>('refused', (e) => say(`${e.payload} is not among the organisations in Settings`)),
    ];
    return () => {
      for (const off of offs) void off.then((f) => f());
    };
  }, [say]);

  useEffect(() => {
    const off = listen<{ name: string; step: string }>(
      'drafting',
      ({ payload: p }) => p && setDrafting((o) => (p.name in o ? { ...o, [p.name]: p.step } : o)),
    );
    return () => void off.then((f) => f());
  }, []);

  const wanted = useMemo(
    () => [...(queue?.queue?.asked ?? []), ...(queue?.queue?.mine ?? []), ...(guest ? [guest] : [])],
    [queue, guest],
  );
  useEffect(() => {
    let live = true;
    const missing = wanted.filter((r) => !files[fileKey(r)] && !asking.current.has(fileKey(r)));
    if (!missing.length) return;
    for (const r of missing) asking.current.add(fileKey(r));
    // One update for all of them, so the list does not reorder eighty times.
    void Promise.allSettled(missing.map((r) => api.files(r).then((f) => [fileKey(r), f] as const))).then((found) => {
      for (const r of missing) asking.current.delete(fileKey(r));
      const good = found.filter((x) => x.status === 'fulfilled').map((x) => x.value);
      if (live || good.length) setFiles((old) => ({ ...old, ...Object.fromEntries(good) }));
      const bad = found.find((x) => x.status === 'rejected');
      if (bad) say(bad.reason);
    });
    return () => {
      live = false;
    };
  }, [wanted]);

  const me = queue?.queue?.me ?? '';
  useEffect(() => {
    if (!me) return;
    for (const r of wanted) {
      const oid = reviewedAt(r, me);
      const key = `past:${keyOf(r)}@${oid}`;
      if (!oid || asking.current.has(key)) continue;
      asking.current.add(key);
      const put = (f: ChangedFile[] | null) => setPasts((o) => ({ ...o, [key]: f }));
      api.filesAt(r, oid).then(put, () => put(null));
    }
  }, [wanted, me]);
  const build = useCallback(
    (raws: RawPr[]) =>
      link(
        raws.map((r) => {
          const nodes = r.reviewThreads.nodes.map((t) => (resolved.includes(t.id) ? { ...t, isResolved: true } : t));
          return toPr(
            resolved.length ? { ...r, reviewThreads: { nodes } } : r,
            me,
            files[fileKey(r)] ?? null,
            rules,
            queue?.briefs[keyOf(r)] ?? guestBrief[fileKey(r)] ?? null,
            queue?.checks[keyOf(r)] ?? null,
          );
        }),
      ),
    [me, files, queue, resolved, guestBrief, rules],
  );
  // A PR you reviewed stays done until its author pushes again.
  const doneNow = useMemo(
    () => Object.fromEntries(wanted.flatMap((r) => (done[fileKey(r)] ? [[keyOf(r), done[fileKey(r)]!]] : []))),
    [wanted, done],
  );
  const [snoozes, setSnoozes] = useSetting<Snoozes>('snoozes', {});
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const items = useMemo(
    () => settle(toItems(build(queue?.queue?.asked ?? [])), snoozes, now),
    [build, queue, snoozes, now],
  );
  // A stack is described once all of its PRs are read. The answer is stored, so asking again costs nothing.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!ai) return;
    for (const i of items.filter((x) => isStack(x) && x.prs.every((p) => p.reading))) {
      const text = stackQuestion(i.prs);
      if (asked.current.has(text)) continue;
      asked.current.add(text);
      api.stackBrief(text).then(
        (b) => setStacks((o) => ({ ...o, [i.id]: b.said })),
        () => {},
      );
    }
  }, [items, ai]);
  // One at a time, and only for a PR that would otherwise enter the fast lane. Each answer is stored for good.
  const checking = useRef(false);
  useEffect(() => {
    const todo = items.flatMap((i) => i.prs).filter(needsSecondRead);
    if (!ai || checking.current || !todo.length) return;
    checking.current = true;
    void (async () => {
      for (const p of todo)
        await api.secondRead(p.raw).then(
          (c) => setQueue((q) => q && { ...q, checks: { ...q.checks, [p.key]: c } }),
          () => {},
        );
      checking.current = false;
    })();
  }, [items, ai]);
  const titles = useMemo(() => Object.fromEntries(Object.entries(stacks).map(([k, v]) => [k, v.title])), [stacks]);
  const mine = useMemo<Item[]>(
    () => build(queue?.queue?.mine ?? []).map((p) => ({ id: p.key, prs: [p], risk: p.risk, group: 'read' })),
    [build, queue],
  );
  const live = (i: Item) => ACTIVE.includes(i.group) && i.prs.some((p) => !doneNow[p.key]);
  const count = items.filter(live).length;
  const ready = !!queue?.queue && queue.queue.asked.every((r) => files[fileKey(r)]);
  useEffect(() => {
    if (ready) api.setWaiting(count).catch(say);
  }, [ready, count, say]);

  const shown = useMemo(
    () => sections(view, view === 'mine' ? mine : items, sorts[view], flats[view]),
    [view, mine, items, sorts, flats],
  );
  const ids = useMemo(() => rowIds(shown, open, selected), [shown, open, selected]);
  const stack = items.find((i) => isStack(i) && `stack:${i.id}` === selected);
  const pr = useMemo<Pr | undefined>(() => {
    const known = [...items, ...mine].flatMap((i) => i.prs).find((p) => p.key === selected);
    return known ?? (guest && build([guest]).find((p) => p.key === selected));
  }, [items, mine, guest, build, selected]);

  /** PRs you opened before Claude had read them, by version. */
  const [analyses, setAnalyses] = useState<Record<string, { since: number; error: string }>>({});
  const analyse = (raw: RawPr) => {
    const id = fileKey(raw);
    setAnalyses((o) => ({ ...o, [id]: { since: Date.now(), error: '' } }));
    api.brief(raw, raw.author?.login === me).then(
      (b) => {
        setGuestBrief((o) => ({ ...o, [id]: b }));
        setAnalyses(({ [id]: _, ...rest }) => rest);
      },
      (e) => setAnalyses((o) => ({ ...o, [id]: { since: 0, error: String(e) } })),
    );
  };
  const unread = ai && pr && !pr.reading && pr.raw.state === 'OPEN' && pr.files?.length ? pr.raw : undefined;
  useEffect(() => {
    if (!unread || !me || analyses[fileKey(unread)]) return;
    // Moving quickly through the list should not start a read on every PR you pass.
    const t = setTimeout(() => analyse(unread), 500);
    return () => clearTimeout(t);
  }, [unread && fileKey(unread), me]);
  const { checks, error: checksError } = useChecks(pr, queue);
  const reviewed = pr && reviewedAt(pr.raw, me);
  const past = pr && reviewed ? pasts[`past:${pr.key}@${reviewed}`] : null;
  const changes = useMemo(() => (past && pr?.files ? toSince(past, pr.files) : null), [past, pr?.files]);
  // A note on the old side has no place beside the version you reviewed.
  const since = whole || (pr && drafts[pr.key]?.notes.some((n) => n.side === 'LEFT')) ? null : changes;

  const select = useCallback((id: string) => {
    setSelected(id);
    setStop('');
    setReply(null);
    setTake(false);
    setWhole(false);
    setLog(null);
    setCommit(null);
    setCommitsOpen(false);
    diff.current?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (!selected && ids[0] && ready) select(ids.find((i) => !i.startsWith('stack:')) ?? ids[0]);
  }, [selected, ids, ready, select]);
  useEffect(() => {
    document.querySelector('#rows [aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  /** Reactions, suggestions and comments, by PR, kept so that coming back shows them at once. */
  const [talkOf, setTalkOf] = useState<Record<string, { all: Extra[]; remarks: Remark[] }>>({});
  const fetchTalk = (raw: RawPr) =>
    api.talk(refOf(raw)).then(
      (x) => setTalkOf((o) => ({ ...o, [keyOf(raw)]: { all: x.extras, remarks: x.remarks } })),
      () => {},
    );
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
      if (!talkOf[keyOf(ahead)]) void fetchTalk(ahead);
      prefetchChecks(ahead);
    }, 800);
    return () => clearTimeout(t);
  }, [selected]);
  const running = focus && focus !== 'asking' ? focus : null;
  const goFocus = (f: Focus) => {
    setFocus(f);
    const key = f.set[f.at];
    if (key) select(key);
  };
  const leaveFocus = () => setFocus(null);
  const step = (by: 1 | -1) => {
    if (running) {
      if (running.at + by < 0) return say('This is the first one');
      if (running.at < running.set.length) goFocus({ ...running, at: running.at + by });
      return;
    }
    const i = ids.indexOf(selected ?? '');
    const next = ids[Math.max(0, Math.min(ids.length - 1, i + by))];
    if (next) select(next);
  };

  // A link or an alert asked for this PR. It may not be in the queue.
  useEffect(() => {
    const ref = status?.opened;
    if (!ref || !queue || followed.current === status.opens) return;
    followed.current = status.opens;
    openRef(ref);
  }, [status, queue, select, say]);
  const openRef = (ref: PrRef) => {
    if (!queue) return;
    const key = nameOf(ref.owner, ref.repo, ref.number);
    const own = queue.queue?.mine.some((r) => keyOf(r) === key);
    setFocus(null);
    setView(own ? 'mine' : 'queue');
    if (own || queue.queue?.asked.some((r) => keyOf(r) === key)) return select(key);
    api.one(ref).then((r) => {
      if (r) {
        setGuest(r);
        select(keyOf(r));
      } else say('GitHub does not know this PR');
    }, say);
  };

  const glide = useRef(0);
  const goTo = useCallback((id: string) => {
    const pane = diff.current;
    const e = document.getElementById(id);
    if (!pane || !e) return false;
    pane.querySelectorAll('.at').forEach((x) => x.classList.remove('at'));
    e.classList.add('at');
    if (!pane.contains(e)) {
      e.scrollIntoView({ block: 'nearest' });
      return true;
    }
    glideTo(pane, e);
    return true;
  }, []);
  const glideTo = (pane: HTMLElement, e: Element, height = 0.2) => {
    // A file that is not drawn takes up less room than its lines, so a place inside it would be measured beyond its end.
    const file = e.closest<HTMLElement>('.f');
    if (file) file.style.contentVisibility = 'visible';
    // The files above have an estimated height until they are drawn, so this repeats until the place holds still.
    let still = 0;
    const land = (left: number) => {
      const off =
        e.getBoundingClientRect().top - pane.getBoundingClientRect().top - Math.max(96, pane.clientHeight * height);
      const before = pane.scrollTop;
      pane.scrollTop += off;
      still = Math.abs(pane.scrollTop - before) < 2 ? still + 1 : 0;
      if (left && still < 8) glide.current = requestAnimationFrame(() => land(left - 1));
    };
    cancelAnimationFrame(glide.current);
    land(40);
  };
  const openFind = () => {
    if (!pr) return;
    const picked = String(getSelection() ?? '').trim();
    setPanel(null);
    setFind((o) => ({
      query: picked && !picked.includes('\n') ? picked : (o?.query ?? ''),
      again: (o?.again ?? 0) + 1,
    }));
  };
  const noteCount = pr ? (drafts[pr.key]?.notes.length ?? 0) : 0;
  const claudes = pr ? undecided(drafts[pr.key]).length : 0;
  /** Straight down the panel: the comments of your draft, "What to read", then the code Claude has not read. */
  const guide = useMemo(() => {
    if (!pr || pr.author === me || log || commit || !(pr.reading || claudes)) return [];
    const notes = drafts[pr.key]?.notes ?? [];
    const missing = new Set(pr.reading?.unread.filter((u) => u.code).map((u) => u.path));
    return [
      // Those on the whole PR are shown above those on lines.
      ...notes.filter((n) => !n.path),
      ...notes.filter((n) => n.path),
      ...(pr.reading?.places ?? []),
      ...(pr.files ?? []).flatMap((f, n) => (missing.has(f.path) ? [{ id: `unread${n}`, path: f.path }] : [])),
    ].map(({ id, path }) => ({ id, path }));
  }, [pr, me, log, commit, claudes, drafts]);
  // The places that left and right walk through.
  useLayoutEffect(() => {
    if (guide.length) return setPlaces(guide.map((g) => g.id));
    // Without a list every change is a stop, in the order they are on screen.
    const guided = !commit && !!log;
    setPlaces(
      [
        ...document.querySelectorAll(`#brief .card, ${guided ? '#diff [data-stop]' : '#diff [data-stop], #diff .hs'}`),
      ].map((e) => e.id),
    );
  }, [guide, pr, folds, viewed, noteCount, claudes, focus, whole, since, log, commit, wholeLog, logReady]);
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

  const onFold = useCallback(
    (path: string) => {
      const f = pr?.files?.find((x) => x.path === path);
      if (pr && f)
        setFolds((old) => ({
          ...old,
          [`${pr.key}|${path}`]: !isShut(
            pr,
            f,
            old,
            viewed,
            !!since,
            !!drafts[pr.key]?.notes.some((n) => n.path === path),
          ),
        }));
    },
    [pr, viewed, since, drafts],
  );
  /** GitHub's name for each PR, known once it has said which files you viewed. */
  const ghIds = useRef<Record<string, string>>({});
  const touched = useRef(new Set<string>());
  const seenFor = pr && `${pr.key}@${pr.raw.headRefOid}`;
  useEffect(() => {
    if (!pr || !seenFor) return;
    const { key, raw } = pr;
    const t = setTimeout(
      () =>
        api.viewed(refOf(raw)).then(
          ({ id, paths }) => {
            ghIds.current[key] = id;
            // What you just ticked here is newer than this answer.
            setViewed((old) => ({
              ...Object.fromEntries(
                Object.entries(old).filter(([k]) => !k.startsWith(`${key}|`) || touched.current.has(`${seenFor}|${k}`)),
              ),
              ...Object.fromEntries(
                paths
                  .map((p) => `${key}|${p}`)
                  .filter((k) => !touched.current.has(`${seenFor}|${k}`))
                  .map((k) => [k, true]),
              ),
            }));
          },
          () => {},
        ),
      200,
    );
    return () => clearTimeout(t);
  }, [seenFor]);
  const onViewed = useCallback(
    (path: string) => {
      if (!pr) return;
      const k = `${pr.key}|${path}`;
      const id = ghIds.current[pr.key];
      // Marks made on an older version of the code no longer count.
      touched.current.add(`${seenFor}|${k}`);
      if (id)
        api.setViewed(refOf(pr.raw), id, path, !viewed[k]).catch((e) => {
          setViewed((old) => ({ ...old, [k]: !!viewed[k] }));
          say(`GitHub did not take the mark. ${e}`);
        });
      setViewed((old) => ({ ...old, [k]: !old[k] }));
      setFolds((old) => ({ ...old, [k]: !viewed[k] }));
    },
    [pr, viewed, seenFor],
  );
  const viewFile = () => {
    const pane = diff.current;
    if (!pr?.files || !pane) return;
    const top = pane.getBoundingClientRect().top + 90;
    const all = [...pane.querySelectorAll('.f')];
    const at = all.findLast((f) => f.getBoundingClientRect().top <= top) ?? all[0];
    if (at) onViewed(pr.files[Number(at.id.slice(1))]!.path);
  };
  const keepPlace = () => {
    const pane = diff.current;
    if (!log && !commit && pane) {
      const top = pane.getBoundingClientRect().top;
      const f = [...pane.querySelectorAll('.f')].findLast((e) => e.getBoundingClientRect().top <= top + 90);
      before.current = { id: f?.id ?? '', off: f ? f.getBoundingClientRect().top - top : 0 };
    }
  };
  const showLog = (c: Check) => {
    if (!c.job) return c.url ? void api.browse(c.url).catch(say) : say('This check has no page');
    if (c.state === 'running') return say('GitHub gives the log once the job has ended');
    if (c.job === log?.job) return closeLog();
    keepPlace();
    setStop('');
    setWholeLog(false);
    setCommit(null);
    setLog(c);
    diff.current?.scrollTo(0, 0);
  };
  const showCommit = (c: Commit) => {
    if (c.oid === commit?.oid) return closeLog();
    keepPlace();
    setStop('');
    setLog(null);
    setCommit(c);
    diff.current?.scrollTo(0, 0);
  };
  const { commits, error: commitsError } = useCommits(pr, commitsOpen);
  const stepCommit = (by: 1 | -1) => {
    const i = commits?.findIndex((c) => c.oid === commit?.oid) ?? -1;
    const next = i < 0 ? undefined : commits![i + by];
    if (next) showCommit(next);
    else say(by > 0 ? 'This is the newest commit' : 'This is the oldest commit');
  };
  /** Back to the diff, where you were. */
  const closeLog = () => {
    setLog(null);
    setCommit(null);
    setStop('');
    cancelAnimationFrame(glide.current);
    const { id, off } = before.current;
    // Files above have an estimated height until they are drawn, so this repeats like a jump does.
    const back = (left: number) => {
      const [pane, f] = [diff.current, document.getElementById(id)];
      if (pane && f) pane.scrollTop += f.getBoundingClientRect().top - pane.getBoundingClientRect().top - off;
      if (left) glide.current = requestAnimationFrame(() => back(left - 1));
    };
    glide.current = requestAnimationFrame(() => back(12));
  };
  const failing = checks?.all.filter((c) => c.state === 'failed' || c.state === 'cancelled') ?? [];
  const firstLog = () => {
    if (log) return closeLog();
    const c = failing.find((x) => x.job) ?? failing[0];
    if (c) showLog(c);
    else say(checks ? 'No check has failed' : 'Reading the checks');
  };
  const [rerunning, setRerunning] = useState<string[]>([]);
  const canRerun = !!pr && failing.some((c) => c.run) && !rerunning.includes(fileKey(pr.raw));
  const extras = pr ? talkOf[pr.key] : undefined;
  useEffect(() => {
    if (!pr) return;
    const { raw } = pr;
    // Known comments show at once and are only refreshed.
    const t = setTimeout(() => void fetchTalk(raw), talkOf[pr.key] ? 600 : 150);
    return () => clearTimeout(t);
  }, [pr && fileKey(pr.raw), queue]);
  const flipFace = (comment: string, content: string) => {
    const flip = <T extends { id: string; reactions: Reaction[] }>(e: T): T => {
      if (e.id !== comment) return e;
      const was = e.reactions.find((r) => r.content === content);
      const n = (was?.count ?? 0) + (was?.mine ? -1 : 1);
      const next = { content, count: n, mine: !was?.mine };
      return {
        ...e,
        reactions: was ? e.reactions.flatMap((r) => (r !== was ? [r] : n ? [next] : [])) : [...e.reactions, next],
      };
    };
    if (pr)
      setTalkOf((o) => {
        const was = o[pr.key];
        return was ? { ...o, [pr.key]: { all: was.all.map(flip), remarks: was.remarks.map(flip) } } : o;
      });
  };
  /** Comments on the whole PR: the one you are writing, by PR, and those GitHub does not show yet. */
  const [sayings, setSayings] = useState<Record<string, NonNullable<Saying>>>({});
  const [said, setSaid] = useState<Record<string, string[]>>({});
  const saying = pr ? (sayings[pr.key] ?? null) : null;
  const openSay = (who?: string) => {
    if (!pr) return;
    setSayings((o) => {
      const was = o[pr.key];
      const text = was?.text ?? '';
      return {
        ...o,
        [pr.key]: {
          images: was?.images ?? [],
          text: who ? `${text}${text && !/\s$/.test(text) ? ' ' : ''}@${who} ` : text,
          again: (was?.again ?? 0) + 1,
        },
      };
    });
  };
  const closeSay = (key: string) => setSayings(({ [key]: _, ...rest }) => rest);
  const sendSay = () => {
    if (!pr || !saying?.text.trim()) return;
    const { key, raw } = pr;
    const was = saying;
    const text = was.text.trim();
    const drop = () => setSaid((o) => ({ ...o, [key]: (o[key] ?? []).filter((x) => x !== text) }));
    closeSay(key);
    setSaid((o) => ({ ...o, [key]: [...(o[key] ?? []), text] }));
    outbox.queue({
      label: `Commenting on ${called(key)}`,
      back: () => {
        drop();
        setSayings((o) => ({ ...o, [key]: was }));
      },
      send: () =>
        api.say(refOf(raw), text, used(text, was.images)).then((warning) => {
          if (warning) setProblem(warning);
          void fetchTalk(raw).finally(drop);
        }),
    });
  };
  const react = (comment: string, content: string) => {
    if (!pr) return;
    const on = ![...(extras?.all ?? []), ...(extras?.remarks ?? [])]
      .find((e) => e.id === comment)
      ?.reactions.some((r) => r.content === content && r.mine);
    const ref = refOf(pr.raw);
    flipFace(comment, content);
    outbox.queue({
      label: on ? 'Adding your reaction' : 'Removing your reaction',
      send: () => api.react(ref, comment, content, on),
      back: () => flipFace(comment, content),
    });
  };
  /** The PRs that go to sleep together: a stack is one piece of work. */
  const bed = () => {
    const i = items.find((x) => `stack:${x.id}` === selected || x.prs.some((p) => p.key === selected));
    return view === 'queue' && i ? i : undefined;
  };
  const askSnooze = () => {
    const i = bed();
    if (!i) return say('Only PRs you were asked to review can be snoozed');
    if (i.group === 'later') {
      setSnoozes((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !i.prs.some((p) => p.key === k))));
      return say('Awake again');
    }
    setPanel('snooze');
  };
  const snooze = (push: boolean) => {
    const i = bed();
    setPanel(null);
    if (!i) return;
    const until = nextMorning(new Date()).getTime();
    const last = i.prs.at(-1)!.key;
    setSnoozes((o) => ({
      ...tidy(o, Date.now()),
      ...Object.fromEntries(i.prs.map((p) => [p.key, push ? { commit: p.raw.headRefOid } : { until }])),
    }));
    say(
      `${isStack(i) ? 'The stack sleeps' : 'It sleeps'} until ${push ? 'the next push' : whenWords(new Date())}. S wakes it.`,
    );
    advance(last);
  };
  const rerun = () => {
    if (!pr || !canRerun) return;
    const { raw, key } = pr;
    const id = fileKey(raw);
    const drop = () => setRerunning((o) => o.filter((x) => x !== id));
    setProblem('');
    setRerunning((o) => [...o, id]);
    // GitHub needs a moment before it shows the new run.
    outbox.queue({
      label: `Running failed checks again on ${called(key)}`,
      back: drop,
      send: () =>
        api.rerun(refOf(raw)).then(() => {
          setTimeout(() => {
            void api.checkNow().catch(say).finally(drop);
          }, 4000);
        }),
    });
  };
  const showTake = () => {
    setTake(!take);
    if (!take)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.getElementById('take')?.scrollIntoView({ block: 'start' })),
      );
  };
  const jump = (path: string, at: number) => {
    const i = pr?.files?.findIndex((f) => f.path === path) ?? -1;
    if (!pr?.files || i < 0) return;
    setLog(null);
    setCommit(null);
    if (since || (only && !document.getElementById(`f${i}`))) setWhole(true);
    if (pr.files[i]!.patch) setFolds((old) => ({ ...old, [`${pr.key}|${path}`]: false }));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const f = document.getElementById(`f${i}`);
        const row = at
          ? [...(f?.querySelectorAll<HTMLElement>('.l2') ?? [])].find((e) => Number(e.dataset.at) >= at)
          : null;
        if (row) row.id ||= `row${i}-${row.dataset.at}`;
        goTo(row?.id ?? `f${i}`);
      }),
    );
  };
  /** Shows the whole diff when the shorter one leaves this place out. */
  const reveal = (id: string, then: (found: boolean) => void = () => {}) => {
    const soon = (f: () => void) => requestAnimationFrame(() => requestAnimationFrame(f));
    setLog(null);
    setCommit(null);
    soon(() => {
      if (goTo(id)) return then(true);
      if (!since && !only) return then(false);
      setWhole(true);
      soon(() => then(goTo(id)));
    });
  };
  const goPlace = (id: string) => {
    const p = guide.find((x) => x.id === id) ?? pr?.reading?.places.find((x) => x.id === id);
    if (pr && p?.path) setFolds((old) => ({ ...old, [`${pr.key}|${p.path}`]: false }));
    setStop(id);
    reveal(id);
  };
  const onThread = (id: string) => {
    const t = pr?.raw.reviewThreads.nodes.find((x) => x.id === id);
    if (pr && t) setFolds((old) => ({ ...old, [`${pr.key}|${t.path}`]: false }));
    reveal(id, (found) => {
      if (!found) say('That comment is not on a line in this diff');
    });
  };
  const own = pr?.author === me;
  const acts = !!pr && own && pr.raw.state === 'OPEN' && !acted[pr.key];
  const canReopen = !!pr && own && pr.raw.state === 'CLOSED' && !acted[pr.key];
  const draft = pr && drafts[pr.key];
  const writes = !!pr && !own && !doneNow[pr.key] && pr.raw.state === 'OPEN';
  const stale = !!draft?.commit && !!pr && draft.commit !== pr.raw.headRefOid;
  const change = (key: string, f: (d: Draft) => Draft, commit = pr?.raw.headRefOid) =>
    setDrafts((old) => {
      const next = f(old[key] ?? { verdict: 'COMMENT', notes: [], commit });
      const { [key]: _, ...rest } = old;
      return next.notes.length || next.claude ? { ...rest, [key]: next } : rest;
    });
  const add: React.ContextType<typeof TalkContext>['add'] = (path, line, side) => {
    if (!pr || !writes) return;
    if (stale) return say('The author pushed. D checks your draft against the new code.');
    const here = draft?.notes.find((n) => n.path === path && n.line === line && n.side === side);
    if (here) return document.querySelector<HTMLTextAreaElement>(`#${here.id} textarea`)?.focus();
    const note: Note = { id: `note${Date.now().toString(36)}`, path, line, side, tag: null, text: '' };
    change(pr.key, (d) => ({ ...d, notes: [...d.notes, note] }));
  };
  const latest = useRef({ selected, done });
  latest.current = { selected, done };
  /** Runs a step of drafting in the background, so you can go on with other PRs. */
  const work = (key: string, job: () => Promise<string>) => {
    setProblem('');
    setDrafting((o) => ({ ...o, [key]: 'Starting' }));
    job()
      .then(
        (m) => say(latest.current.selected === key ? m : `${called(key)}: ${m}`),
        (e) => setProblem(`The draft of ${called(key)} failed. ${e}`),
      )
      .finally(() => setDrafting(({ [key]: _, ...rest }) => rest));
  };
  const startDraft = () => {
    if (!pr?.files || !writes || drafting[pr.key]) return;
    if (!ai) return say('Claude is off in Settings');
    const { key, raw, files: now } = pr;
    const commit = raw.headRefOid;
    if (draft && stale) {
      const asked = toAsk(draft);
      return work(key, async () => {
        const [before, again] = await Promise.all([
          api.filesAt(raw, draft.commit!),
          asked.length
            ? api.recheck(
                raw,
                asked.map((n) => ({ path: n.path!, line: n.line, text: n.text })),
              )
            : null,
        ]);
        const { fixed } = restand(draft, asked, again, before, now, commit);
        change(key, (d) => restand(d, asked, again, before, now, commit).draft);
        return fixed
          ? `${fixed} ${fixed === 1 ? 'comment is' : 'comments are'} dealt with, the rest still stand`
          : 'Every comment still stands';
      });
    }
    if (draft?.claude) return say('This code is already drafted');
    work(key, async () => {
      const said = await api.draftReview(raw);
      if (latest.current.done[fileKey(raw)]) return 'drafted, but you have already reviewed it';
      const notes = toNotes(said, now, `note${Date.now().toString(36)}`);
      change(
        key,
        (d) => ({
          ...d,
          commit,
          verdict: d.notes.length && !notes.length ? d.verdict : suggested(notes),
          notes: [...d.notes, ...notes],
          claude: { dropped: said.dropped, unread: said.unread.length },
        }),
        commit,
      );
      return notes.length
        ? `${notes.length} ${notes.length === 1 ? 'comment' : 'comments'} to check. Y or X takes you to the first.`
        : 'Claude found nothing to raise';
    });
  };
  const goNote = (id: string) => {
    const n = draft?.notes.find((x) => x.id === id);
    if (pr && n?.path) setFolds((old) => ({ ...old, [`${pr.key}|${n.path}`]: false }));
    setStop(id);
    reveal(id);
  };
  const decide = (keep: boolean, id = stop) => {
    if (!pr || !draft || !writes) return;
    const at = draft.notes.findIndex((n) => n.by && n.id === id);
    const open = undecided(draft).filter((n) => n.id !== id);
    if (at >= 0) change(pr.key, (d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, keep } : n)) }));
    const next = open.find((n) => draft.notes.indexOf(n) > at) ?? open[0];
    if (next) return goNote(next.id);
    if (at < 0) return say('No drafted comments left to check');
    const kept = written({ ...draft, notes: draft.notes.map((n) => (n.id === id ? { ...n, keep } : n)) }).length;
    say(kept ? `All checked. ⌘⏎ posts ${kept} ${kept === 1 ? 'comment' : 'comments'}.` : 'All checked, nothing kept');
  };
  const openEdit = () => {
    if (acts) setPanel('edit');
  };
  const editNote = () => {
    const n = draft?.notes.find((x) => x.id === stop) ?? undecided(draft)[0];
    if (!n) return;
    goNote(n.id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const t = document.querySelector<HTMLTextAreaElement>(`#${n.id} textarea`);
          t?.focus({ preventScroll: true });
          t?.setSelectionRange(t.value.length, t.value.length);
        }),
      ),
    );
  };
  const discard = () => {
    if (!pr || !draft) return;
    const { key } = pr;
    const was = draft;
    setPanel(null);
    setDrafts(({ [key]: _, ...rest }) => rest);
    outbox.queue({
      label: 'Discarding the draft',
      send: () => Promise.resolve(),
      back: () => setDrafts((o) => ({ ...o, [key]: was })),
    });
  };
  const advance = (from: string) => {
    if (running) return goFocus({ ...running, at: running.at + 1 });
    const order = sections('queue', items, sorts.queue, flats.queue)
      .filter((s) => s.id === 'all' || (ACTIVE as string[]).includes(s.id))
      .flatMap((s) => s.items)
      .flatMap((i) => i.prs.map((p) => p.key));
    const i = order.indexOf(from);
    const next = [...order.slice(i + 1), ...order.slice(0, Math.max(0, i))].find((k) => !doneNow[k] && k !== from);
    if (view === 'queue' && next) select(next);
  };
  const post = (d: Draft, what: string) => {
    if (!pr || !writes) return;
    const { key, raw } = pr;
    const id = fileKey(raw);
    setProblem('');
    setDone((o) => ({ ...o, [id]: what }));
    outbox.queue({
      label: `${what === 'Approved' ? 'Approving' : 'Reviewing'} ${called(key)}`,
      send: () =>
        api.review(refOf(raw), toReview(d, raw.headRefOid, config.tags)).then(() => {
          change(key, () => ({ verdict: 'COMMENT', notes: [] }));
          const learnt = lessons(d);
          if (learnt.length) api.learn(learnt).catch(say);
          void api.checkNow();
        }),
      back: () => {
        setDone(({ [id]: _, ...rest }) => rest);
        setView('queue');
        setFocus((f) => (f && f !== 'asking' && f.set.includes(key) ? { ...f, at: f.set.indexOf(key) } : f));
        select(key);
      },
    });
    advance(key);
  };
  const canPost = !!draft && !stale && (draft.verdict === 'APPROVE' || written(draft).length > 0);
  const approve = () => {
    if (writes && !draft) post({ verdict: 'APPROVE', notes: [] }, 'Approved');
  };
  const postDraft = () => {
    if (stale) return say('The author pushed. D checks your draft against the new code.');
    setPanel(null);
    if (draft && canPost) post(draft, draft.verdict === 'APPROVE' ? 'Approved' : 'Reviewed');
  };
  const spotsKey = JSON.stringify(
    (draft?.notes ?? []).filter((n) => n.path).map(({ id, path, line, side }) => ({ id, path, line, side })),
  );
  const spots = useMemo<Spot[]>(() => JSON.parse(spotsKey), [spotsKey]);
  const startReply = (thread: string) => {
    const t = pr?.raw.reviewThreads.nodes.find((x) => x.id === thread);
    if (!pr || !t) return;
    setFolds((old) => ({ ...old, [`${pr.key}|${t.path}`]: false }));
    // The box opens at the line, or in the list when the diff does not show that line.
    reveal(thread, (found) => setReply({ thread, inList: !found, text: '' }));
  };
  const sendReply = () => {
    if (!pr || !reply?.text.trim()) return;
    const { thread, text: body } = reply;
    const was = reply;
    const drop = () =>
      setReplies(({ [thread]: all = [], ...rest }) =>
        all.length > 1 ? { ...rest, [thread]: all.slice(0, -1) } : rest,
      );
    setReplies((o) => ({ ...o, [thread]: [...(o[thread] ?? []), body.trim()] }));
    setReply(null);
    outbox.queue({
      label: 'Sending your reply',
      send: () =>
        api
          .reply(refOf(pr.raw), thread, body.trim())
          .then(() => api.checkNow())
          .then(drop),
      back: () => {
        drop();
        setReply(was);
      },
    });
  };
  const resolve = (thread: string) => {
    if (!pr) return;
    setResolved((o) => [...o, thread]);
    outbox.queue({
      label: 'Resolving the thread',
      send: () => api.resolve(refOf(pr.raw), thread),
      back: () => setResolved((o) => o.filter((x) => x !== thread)),
    });
  };
  const applySuggestion = (e: Extra) => {
    if (!pr || !acts || !e.change) return;
    const { raw } = pr;
    const { text } = e.change;
    setResolved((o) => [...o, e.thread]);
    const back = () => setResolved((o) => o.filter((x) => x !== e.thread));
    outbox.queue({
      label: 'Committing the suggested change',
      back,
      send: () =>
        api.applySuggestion(refOf(raw), e.id, raw.headRefOid, text).then(() => {
          say('Committed to your branch');
          void api.checkNow().catch(say);
        }),
    });
  };
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    api.people().then(
      (p) => {
        if (p.length) setPeople(p);
      },
      () => {},
    );
  }, [queue]);
  const near = pr
    ? [
        ...new Set(
          [
            pr.author,
            ...pr.raw.reviewThreads.nodes.flatMap((t) => t.comments.nodes.map((c) => c.author?.login)),
            ...pr.raw.latestReviews.nodes.map((r) => r.author?.login),
            ...(extras?.remarks.filter((r) => !r.bot).map((r) => r.who) ?? []),
          ].filter((x) => x !== undefined && x !== me) as string[],
        ),
      ]
    : [];
  const talk: React.ContextType<typeof TalkContext> = {
    people,
    near,
    say,
    extras: extras?.all ?? NO_EXTRAS,
    react,
    apply: acts ? applySuggestion : null,
    canComment: writes && !stale,
    tags: config.tags,
    notes: draft?.notes ?? [],
    stop,
    decide,
    reply,
    replies,
    add,
    startReply,
    sendReply,
    resolve,
    edit: (id, c) => {
      if (pr) change(pr.key, (d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...c } : n)) }));
    },
    remove: (id) => {
      if (pr) change(pr.key, (d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
    },
    typeReply: (t) => setReply((o) => o && { ...o, text: t }),
    cancelReply: () => setReply(null),
  };
  const openOwn = () => {
    if (!pr || !acts) return;
    const { key, raw } = pr;
    setPanel('own');
    setPlan({ key, error: '', method: '' });
    if (raw.isDraft) return;
    const put = (p: Partial<NonNullable<typeof plan>>) => setPlan((o) => (o?.key === key ? { ...o, ...p } : o));
    api.mergePlan(refOf(raw)).then(
      (p) => put({ plan: p, method: p.methods[0] ?? '' }),
      (e) => put({ error: String(e) }),
    );
  };
  /** Shows the result at once, and sends it when the time to undo is over. */
  const act = (raw: RawPr, label: string, after: string, send: () => Promise<void>, gone = false) => {
    const key = keyOf(raw);
    const drop = () => setActed(({ [key]: _, ...rest }) => rest);
    setPanel(null);
    setProblem('');
    setActed((o) => ({ ...o, [key]: after }));
    outbox.queue({
      label: `${label} ${called(key)}`,
      back: drop,
      send: () =>
        send().then(() => {
          const again =
            guest && keyOf(guest) === key
              ? api.one(refOf(raw)).then(
                  (r) => {
                    if (r) setGuest((o) => (o && keyOf(o) === key ? r : o));
                  },
                  () => {},
                )
              : null;
          void Promise.all([api.checkNow().catch(say), again]).finally(() => {
            drop();
            if (gone && !again && latest.current.selected === key) setSelected(null);
          });
        }),
    });
  };
  const confirmOwn = () => {
    if (!pr || !acts) return;
    const { raw } = pr;
    if (raw.isDraft) return act(raw, 'Marking ready', 'Ready for review', () => api.setDraft(refOf(raw), false));
    const p = plan?.key === pr.key ? plan.plan : undefined;
    if (!p || p.way === 'no') return;
    const [label, after] = {
      direct: ['Merging', 'Merged'],
      queue: ['Queueing', 'In the merge queue'],
      auto: ['Setting to merge when ready', 'Merges when ready'],
      stop: ['Taking out', 'Taken out'],
    }[p.way] as [string, string];
    act(raw, label, after, () => api.merge(refOf(raw), p.way, plan!.method, raw.headRefOid), p.way === 'direct');
  };
  const toDraft = () => {
    if (pr && acts) act(pr.raw, 'Turning into a draft', 'Back in draft', () => api.setDraft(refOf(pr.raw), true));
  };
  const close = () => {
    if (pr && acts) act(pr.raw, 'Closing', 'Closed', () => api.setOpen(refOf(pr.raw), false), true);
  };
  const reopen = () => {
    if (pr && canReopen) act(pr.raw, 'Reopening', 'Open again', () => api.setOpen(refOf(pr.raw), true));
  };
  /** How far your PRs are behind, by commit. */
  const [behinds, setBehinds] = useState<Record<string, Behind>>({});
  const mineOpen = acts && pr ? pr.raw : undefined;
  useEffect(() => {
    if (!mineOpen) return;
    const id = fileKey(mineOpen);
    const t = setTimeout(
      () =>
        api.behind(refOf(mineOpen), mineOpen.headRefName).then(
          (b) => setBehinds((o) => ({ ...o, [id]: b })),
          () => {},
        ),
      200,
    );
    return () => clearTimeout(t);
  }, [mineOpen && fileKey(mineOpen), queue]);
  const behind = mineOpen && behinds[fileKey(mineOpen)];
  const canUpdate = !!behind?.can && behind.commits > 0;
  const update = () => {
    if (!mineOpen || !behind) return;
    if (!canUpdate)
      return say(
        behind.commits
          ? 'GitHub cannot update it, because the changes conflict. H opens Claude Code.'
          : `It already has everything from ${behind.base}`,
      );
    act(mineOpen, `Merging ${behind.base} into`, `Updated from ${behind.base}`, () =>
      api.updateBranch(refOf(mineOpen), mineOpen.headRefName, mineOpen.headRefOid),
    );
  };
  const handing = useRef(false);
  const handOff = () => {
    if (!pr || !acts || handing.current) return;
    handing.current = true;
    say('Opening Claude Code');
    api
      .handOff(
        refOf(pr.raw),
        pr.raw.headRefName,
        blockers(pr).map((b) =>
          b === 'CI is failing' && failing.length ? `CI is failing: ${failing.map((c) => c.name).join(', ')}` : b,
        ),
      )
      .then(
        (where) => say(`Opened in ${where}`),
        (e) => setProblem(`Claude Code did not open. ${e}`),
      )
      .finally(() =>
        setTimeout(() => {
          handing.current = false;
        }, 2000),
      );
  };
  const github = () => {
    if (pr) api.browse(pr.raw.url).catch(say);
  };
  const resize = (by: number) => {
    setText((v) => (by ? Math.max(10, Math.min(18, v + by)) : 13));
    setCode((v) => (by ? Math.max(9, Math.min(18, v + by)) : 12));
  };
  const flip = () => setTheme((x) => (x === 'dark' ? 'light' : 'dark'));
  const sync = () => {
    if (!status?.syncing) api.checkNow().catch(say);
  };
  const startFocus = () => {
    setPanel(null);
    setFocus('asking');
  };
  const only = !!running && !whole && !changes && !draft && !!pr?.reading?.places.length;
  const canShorten = !!changes || (!!running && !draft && !!pr?.reading?.places.length);
  const show = (v: View) => {
    setFocus(null);
    setView(v);
    setSelected(null);
  };

  const press = useRef<(e: KeyboardEvent) => void>(() => {});
  press.current = (e) => {
    const k = e.key.toLowerCase();
    if (e.metaKey && k === 'k') {
      e.preventDefault();
      return setPanel('search');
    }
    if (e.metaKey && k === ',') {
      e.preventDefault();
      return setPanel('settings');
    }
    if (e.metaKey && k === 'r') {
      e.preventDefault();
      return sync();
    }
    if (e.metaKey && (k === '1' || k === '2') && !panel) {
      e.preventDefault();
      return show(k === '1' ? 'queue' : 'mine');
    }
    // In a text box, ⌘Z belongs to the text.
    if (
      e.metaKey &&
      !e.shiftKey &&
      k === 'z' &&
      outbox.label &&
      !(e.target instanceof HTMLElement && e.target.matches('input,textarea'))
    ) {
      e.preventDefault();
      return outbox.undo();
    }
    if (e.metaKey && k === 'f') {
      e.preventDefault();
      return openFind();
    }
    if (e.metaKey && k === 'g') {
      e.preventDefault();
      return findStep.current(e.shiftKey ? -1 : 1);
    }
    if (e.metaKey && k === 'enter') {
      e.preventDefault();
      return panel === 'own'
        ? confirmOwn()
        : reply
          ? sendReply()
          : saying && (e.target as HTMLElement).closest?.('#remarks')
            ? sendSay()
            : postDraft();
    }
    if (k === 'escape' && e.target instanceof HTMLTextAreaElement) {
      e.target.blur();
      if (reply && !reply.text.trim()) setReply(null);
      if (pr && saying && !saying.text.trim()) closeSay(pr.key);
      return;
    }
    if (e.metaKey && ['=', '+', '-', '0'].includes(k)) {
      e.preventDefault();
      return resize(k === '0' ? 0 : k === '-' ? -0.5 : 0.5);
    }
    // Search handles Esc itself, because it may only go back a level.
    if (k === 'escape')
      return panel === 'search'
        ? undefined
        : panel
          ? setPanel(null)
          : find
            ? setFind(null)
            : log || commit
              ? closeLog()
              : leaveFocus();
    if (panel === 'snooze' && !e.metaKey && (k === '1' || k === '2')) {
      e.preventDefault();
      return snooze(k === '2');
    }
    if (
      panel === 'search' ||
      panel === 'help' ||
      panel === 'preview' ||
      panel === 'own' ||
      panel === 'snooze' ||
      panel === 'edit' ||
      panel === 'settings' ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      (e.target instanceof HTMLElement && e.target.matches('input:not([type=checkbox]),textarea,select'))
    )
      return;
    if (focus === 'asking') return;
    if (running && !running.set[running.at]) {
      if (k === 'enter') leaveFocus();
      if (k === 'z') outbox.undo();
      if (k === 'arrowup') step(-1);
      return;
    }
    // On a button reached with Tab, these two press it.
    if ((k === 'enter' || k === ' ') && e.target instanceof HTMLElement && e.target.matches('button,summary')) return;
    const pane = diff.current;
    const keys: Record<string, () => void> = {
      arrowdown: () => step(1),
      arrowup: () => step(-1),
      arrowright: () => hop(1),
      arrowleft: () => hop(-1),
      v: viewFile,
      g: github,
      a: approve,
      t: showTake,
      m: () => {
        if (acts) openOwn();
        else if (canReopen) reopen();
      },
      u: update,
      h: handOff,
      d: startDraft,
      y: () => decide(true),
      x: () => decide(false),
      e: () => {
        if (acts) openEdit();
        else editNote();
      },
      b: () => setDescription((x) => !x),
      c: () => {
        if (writes) add(null, 0, 'RIGHT');
        else if (pr?.raw.state === 'OPEN') openSay();
      },
      z: outbox.undo,
      '?': () => setPanel('help'),
      '\\': () => setList((x) => !x),
      f: () => {
        if (!focus) startFocus();
      },
      l: firstLog,
      r: rerun,
      s: askSnooze,
      w: () => {
        if (log) setWholeLog((x) => !x);
        else if (canShorten && !commit) setWhole((x) => !x);
      },
      1: () => show('queue'),
      2: () => show('mine'),
      ' ': () => pane?.scrollBy({ top: (e.shiftKey ? -0.8 : 0.8) * pane.clientHeight }),
      enter: () => {
        if (stack) select(stack.prs[0]!.key);
      },
    };
    if (keys[k]) {
      e.preventDefault();
      keys[k]();
    }
  };
  // Your own scrolling always wins.
  useEffect(() => {
    const stopGlide = () => cancelAnimationFrame(glide.current);
    addEventListener('wheel', stopGlide, { passive: true });
    return () => removeEventListener('wheel', stopGlide);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => press.current(e);
    // Links inside descriptions open in the browser, never in this window.
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (a) {
        e.preventDefault();
        if (a.protocol === 'https:') api.browse(a.href).catch(say);
      }
      // A clicked button must not swallow the next space or enter.
      if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    };
    addEventListener('keydown', down);
    addEventListener('click', click);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('click', click);
    };
  }, [say]);
  useEffect(() => {
    document.documentElement.style.setProperty('--t', `${text}px`);
    document.documentElement.style.setProperty('--code', `${code}px`);
    document.documentElement.style.setProperty('--w1', `${widths.list}px`);
    document.documentElement.style.setProperty('--w2', `${widths.brief}px`);
    document.documentElement.dataset.theme = theme;
  }, [text, code, widths, theme]);

  const synced = syncedWords(status?.synced_at ?? null, new Date(now));
  const commands: Command[] = [
    ...(writes && !draft ? [{ name: 'Approve', key: 'A', run: approve }] : []),
    ...(writes && ai && (stale || !draft?.claude)
      ? [
          {
            name: stale ? 'Check the draft against the new code' : 'Draft a review with Claude',
            key: 'D',
            also: 'comments',
            run: startDraft,
          },
        ]
      : []),
    ...(writes ? [{ name: 'Comment on the whole PR', key: 'C', run: () => add(null, 0, 'RIGHT') }] : []),
    ...(acts && pr
      ? [
          {
            name: pr.raw.isDraft ? 'Mark ready for review' : merging(pr.raw) ? 'Stop merging' : 'Merge',
            key: 'M',
            run: openOwn,
          },
          { name: 'Fix in Claude Code', key: 'H', also: 'rex terminal hand', run: handOff },
        ]
      : []),
    ...(canUpdate
      ? [{ name: `Update the branch from ${behind.base}`, key: 'U', also: 'merge main sync behind', run: update }]
      : []),
    ...(pr && !writes && pr.raw.state === 'OPEN'
      ? [{ name: 'Comment on the whole PR', key: 'C', run: () => openSay() }]
      : []),
    ...(acts
      ? [
          {
            name: 'Edit the title, description, labels or reviewers',
            key: 'E',
            also: 'rename request review',
            run: openEdit,
          },
        ]
      : []),
    ...(acts && pr && !pr.raw.isDraft ? [{ name: 'Turn back into a draft', run: toDraft }] : []),
    ...(acts ? [{ name: 'Close without merging', also: 'abandon', run: close }] : []),
    ...(canReopen ? [{ name: 'Reopen', key: 'M', run: reopen }] : []),
    ...(pr?.reading || (stack && stacks[stack.id])
      ? [
          {
            name: "Claude's take",
            key: 'T',
            also: 'opinion think',
            run: () => {
              if (!take) showTake();
            },
          },
        ]
      : []),
    ...(pr
      ? [
          {
            name: 'Show the commits',
            also: 'history',
            run: () => {
              setCommitsOpen(true);
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  document.querySelector('.commits')?.closest('details')?.scrollIntoView({ block: 'start' }),
                ),
              );
            },
          },
        ]
      : []),
    ...(pr
      ? [
          { name: 'Open on GitHub', key: 'G', run: github },
          { name: 'Mark the file viewed', key: 'V', run: viewFile },
        ]
      : []),
    ...(failing.length
      ? [
          {
            name: log ? 'Close the log' : 'Log of the first failed check',
            key: 'L',
            also: 'ci checks error',
            run: firstLog,
          },
        ]
      : []),
    ...(canRerun ? [{ name: 'Run failed checks again', key: 'R', also: 'ci rerun retry', run: rerun }] : []),
    ...(canShorten && !log && !commit
      ? [{ name: whole ? 'Show less of the diff' : 'Show the whole diff', key: 'W', run: () => setWhole((x) => !x) }]
      : []),
    ...(pr ? [{ name: 'Find in the diff', key: '⌘F', also: 'search text', run: openFind }] : []),
    ...(view === 'queue' && selected
      ? [{ name: 'Snooze, or wake', key: 'S', also: 'later tomorrow hide', run: askSnooze }]
      : []),
    { name: 'Next place to read', key: '→', run: () => hop(1) },
    { name: 'Previous place to read', key: '←', run: () => hop(-1) },
    { name: 'Next PR', key: '↓', run: () => step(1) },
    { name: 'Previous PR', key: '↑', run: () => step(-1) },
    {
      name: 'Sort the list',
      note: SORTS[sorts[view]].toLowerCase(),
      also: 'order risk updated newest oldest smallest largest groups',
      menu: [
        ...Object.entries(SORTS).map(([k, name]) => ({
          name,
          on: sorts[view] === k,
          run: () => setSorts((o) => ({ ...o, [view]: k as Sort })),
        })),
        {
          name: 'Keep the groups',
          on: !flats[view],
          line: true,
          run: () => setFlats((o) => ({ ...o, [view]: !o[view] })),
        },
      ],
    },
    { name: running ? 'Leave focus mode' : 'Start focus mode', key: 'F', run: running ? leaveFocus : startFocus },
    { name: 'Sync with GitHub', key: '⌘R', also: 'check now refresh reload', run: sync },
    { name: 'Show PRs to review', key: '1', run: () => show('queue') },
    { name: 'Show your PRs', key: '2', run: () => show('mine') },
    { name: 'Hide or show descriptions', key: 'B', run: () => setDescription((x) => !x) },
    { name: 'Hide or show the list', key: '\\', run: () => setList((x) => !x) },
    { name: 'Switch light and dark', also: 'theme', run: flip },
    { name: 'Settings', key: '⌘,', also: 'text size theme login alerts', run: () => setPanel('settings') },
    { name: 'Show all keys', key: '?', run: () => setPanel('help') },
  ];
  const everyPr: Command[] = (
    [
      ['queue', items],
      ['mine', mine],
    ] as const
  ).flatMap(([v, all]) =>
    all.flatMap((i) =>
      i.prs.map((p) => ({
        name: p.title,
        note: `${called(p.key)} · ${p.author}`,
        risk: p.risk,
        run: () => {
          setFocus(null);
          setView(v);
          setOpen((o) => [...new Set([...o, v === 'mine' ? mineGroupOf(p) : i.group])]);
          select(p.key);
        },
      })),
    ),
  );
  const marks = Object.fromEntries([
    ...items
      .filter((i) => i.group === 'later')
      .flatMap((i) => i.prs.map((p) => [p.key, untilWords(snoozes[p.key]!, new Date(now))] as const)),
    ...mine.flatMap(({ prs: [p] }) => (merging(p!.raw) ? [[p!.key, merging(p!.raw)] as const] : [])),
    ...Object.entries(acted).map(([k, what]) => [k, what.toLowerCase()] as const),
    ...Object.entries(drafts).map(
      ([k, d]) => [k, undecided(d).length ? `${undecided(d).length} to check` : 'draft'] as const,
    ),
    ...Object.keys(drafting).map((k) => [k, 'drafting'] as const),
  ]);
  const inDraft = mine.filter((i) => i.prs[0]!.raw.isDraft).length;
  return (
    <TalkContext value={talk}>
      {running ? (
        <FocusBar
          focus={running}
          prs={new Map(items.flatMap((i) => i.prs.map((p) => [p.key, p])))}
          onStep={step}
          onClose={leaveFocus}
        />
      ) : (
        <header id="bar" data-tauri-drag-region>
          <div className="lights" data-tauri-drag-region>
            <div className="seg">
              {(
                [
                  ['queue', 'To review', count],
                  ['mine', 'Yours', mine.length],
                ] as const
              ).map(([v, name, n]) => (
                <button type="button" key={v} aria-pressed={view === v} onClick={() => show(v)}>
                  {name}
                  <b>{n}</b>
                </button>
              ))}
            </div>
          </div>
          <button type="button" id="find" onClick={() => setPanel('search')}>
            <SearchIcon />
            <span>Search or jump to a PR</span>
            <kbd>⌘K</kbd>
          </button>
          <div className="right">
            <span className="h">
              {queue?.queue?.failed.length
                ? `${queue.queue.failed.length} PRs could not be read`
                : status?.reading
                  ? `Claude is reading ${status.reading} ${status.reading === 1 ? 'PR' : 'PRs'}`
                  : ''}
            </span>
            <Update onSay={say} />
            <button
              type="button"
              className={`btn bare sync${status?.syncing ? ' on' : ''}`}
              aria-label="Sync with GitHub"
              data-tip={`${status?.problem && !status.syncing ? `${status.problem} · ` : ''}Sync now ⌘R`}
              onClick={sync}
            >
              <SyncIcon />
              <span className={status?.problem && !status.syncing ? 'minus' : ''}>
                {status?.syncing ? 'Syncing' : `${status?.problem ? 'Sync failed, last' : 'Synced'} ${synced}`}
              </span>
            </button>
            <button
              type="button"
              className="btn bare ico"
              aria-label="Focus mode"
              data-tip="Focus mode F"
              onClick={startFocus}
            >
              <FocusIcon />
            </button>
            <button
              type="button"
              className="btn bare ico"
              aria-label="Keyboard shortcuts"
              data-tip="Shortcuts ?"
              onClick={() => setPanel('help')}
            >
              <KeysIcon />
            </button>
            <button
              type="button"
              className="btn bare ico"
              aria-label="Settings"
              data-tip="Settings ⌘,"
              aria-expanded={panel === 'settings'}
              onClick={() => setPanel('settings')}
            >
              <GearIcon />
            </button>
          </div>
        </header>
      )}
      <main id="app" className={list && !running ? '' : 'nolist'}>
        <List
          view={view}
          list={shown}
          open={open}
          selected={selected}
          done={doneNow}
          drafts={marks}
          titles={titles}
          sort={sorts[view]}
          flat={flats[view]}
          count={view === 'mine' ? mine.length : count}
          note={view === 'mine' ? `open, ${inDraft} in draft` : count === 1 ? 'needs your review' : 'need your review'}
          onOpen={(id) => setOpen((o) => toggle(o, id))}
          onSelect={select}
          onStep={step}
          onSort={(s) => setSorts((o) => ({ ...o, [view]: s }))}
          onFlat={(f) => setFlats((o) => ({ ...o, [view]: f }))}
        />
        <section id="mid">
          <div id="brief" className="scroll" key={selected}>
            {stack ? (
              <StackBrief item={stack} said={stacks[stack.id]} take={take} onTake={setTake} onSelect={select} />
            ) : pr ? (
              <Brief
                pr={pr}
                ai={ai}
                mine={pr.author === me}
                guide={{
                  stop,
                  take,
                  description,
                  onDescription: setDescription,
                  onTake: setTake,
                  onPlace: goPlace,
                  onJump: jump,
                }}
                onThread={onThread}
                onGithub={github}
                remarks={
                  <Remarks
                    key={`remarks ${pr.key}`}
                    all={extras?.remarks}
                    sent={said[pr.key] ?? []}
                    saying={saying}
                    canSay={pr.raw.state === 'OPEN'}
                    onType={(text) =>
                      setSayings((o) => ({ ...o, [pr.key]: { again: 0, images: [], ...o[pr.key], text } }))
                    }
                    onImage={(i) =>
                      setSayings((o) => ({
                        ...o,
                        [pr.key]: { again: 0, text: '', ...o[pr.key], images: [...(o[pr.key]?.images ?? []), i] },
                      }))
                    }
                    onOpen={openSay}
                    onSend={sendSay}
                    onCancel={() => closeSay(pr.key)}
                  />
                }
                bots={<BotRemarks key={`bots ${pr.key}`} all={extras?.remarks} />}
                analysis={
                  unread && (
                    <Analysing
                      key={`analysis ${pr.key}`}
                      since={analyses[fileKey(unread)]?.since || null}
                      error={analyses[fileKey(unread)]?.error ?? ''}
                      onRetry={() => analyse(unread)}
                    />
                  )
                }
                contents={
                  <Fragment key={`contents ${pr.key}`}>
                    <Commits
                      pr={pr}
                      list={commits}
                      at={commit?.oid ?? ''}
                      open={commitsOpen}
                      error={commitsError}
                      onToggle={setCommitsOpen}
                      onPick={showCommit}
                    />
                    <Files pr={pr} viewed={viewed} onJump={jump} />
                  </Fragment>
                }
                ci={(tone, label) => (
                  <CiFact
                    tone={tone}
                    label={label}
                    checks={checks}
                    error={checksError}
                    at={log?.job ?? null}
                    onLog={showLog}
                    onRerun={canRerun ? rerun : null}
                  />
                )}
                behind={behind}
                onUpdate={canUpdate ? update : null}
                review={
                  draft && (
                    <ReviewList
                      draft={draft}
                      stop={stop}
                      onNote={goNote}
                      onPreview={() => setPanel('preview')}
                      onDiscard={discard}
                    />
                  )
                }
              />
            ) : (
              <p className="mid">{queue?.queue ? 'Nothing selected' : 'Reading your queue from GitHub'}</p>
            )}
          </div>
          <div id="act">
            {pr && doneNow[pr.key] && <span className="mid">{doneNow[pr.key]}.</span>}
            {pr && acted[pr.key] && <span className="mid">{acted[pr.key]}.</span>}
            {pr && acts && (
              <>
                <button
                  type="button"
                  className={`btn${!pr.raw.isDraft || !blockers(pr).length ? ' main' : ''}`}
                  onClick={openOwn}
                >
                  {pr.raw.isDraft ? 'Mark ready' : merging(pr.raw) ? 'Stop merging' : 'Merge'} <kbd>M</kbd>
                </button>
                <button
                  type="button"
                  className="btn"
                  title="Open Claude Code on this PR, in your own checkout"
                  onClick={handOff}
                >
                  Fix in Claude Code <kbd>H</kbd>
                </button>
              </>
            )}
            {canReopen && (
              <button type="button" className="btn main" onClick={reopen}>
                Reopen <kbd>M</kbd>
              </button>
            )}
            {pr && drafting[pr.key] && (
              <div className="prog" style={{ '--v': STEPS[drafting[pr.key]!] ?? 0.02 } as React.CSSProperties}>
                <span>{drafting[pr.key]}</span>
                <i />
              </div>
            )}
            {writes && !draft && (
              <>
                <button type="button" className="btn main" onClick={approve}>
                  Approve <kbd>A</kbd>
                </button>
                {ai && !drafting[pr.key] && (
                  <button
                    type="button"
                    className="btn"
                    title="Claude reads the code and drafts comments. You decide which ones to post."
                    onClick={startDraft}
                  >
                    <span>
                      Draft<span className="roomy"> review</span> with Claude
                    </span>{' '}
                    <kbd>D</kbd>
                  </button>
                )}
                <button type="button" className="btn" onClick={() => add(null, 0, 'RIGHT')}>
                  Comment <kbd>C</kbd>
                </button>
              </>
            )}
            {writes && draft && stale && !drafting[pr.key] && (
              <>
                <span className="mid">The author pushed after this draft.</span>
                <span className="sp" />
                <button type="button" className="btn main" onClick={startDraft}>
                  Check it again <kbd>D</kbd>
                </button>
              </>
            )}
            {writes && draft && !stale && (
              <>
                <div className="seg">
                  {(Object.entries(VERDICTS) as [Verdict, string][]).map(([v, name]) => (
                    <button
                      type="button"
                      key={v}
                      aria-pressed={draft.verdict === v}
                      onClick={() => change(pr.key, (d) => ({ ...d, verdict: v }))}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <span className="sp" />
                <button type="button" className="btn main" disabled={!canPost} onClick={postDraft}>
                  Post {written(draft).length || ''} <kbd>⌘⏎</kbd>
                </button>
              </>
            )}
            {pr && !draft && (
              <>
                <span className="sp" />
                <button type="button" className="btn bare spare" onClick={github}>
                  GitHub <kbd>G</kbd>
                </button>
              </>
            )}
            {stack && (
              <button type="button" className="btn main" onClick={() => select(stack.prs[0]!.key)}>
                Start at the bottom <kbd>⏎</kbd>
              </button>
            )}
          </div>
        </section>
        <section id="diff" className="scroll" ref={diff}>
          {stack ? (
            <StackMap item={stack} onSelect={select} />
          ) : pr && log ? (
            <LogView
              key={log.job}
              pr={refOf(pr.raw)}
              check={log}
              whole={wholeLog}
              find={find?.query ?? ''}
              position={`${places.indexOf(stop) + 1} of ${places.length}`}
              onWhole={() => setWholeLog((x) => !x)}
              onHop={hop}
              onReady={() => setLogReady((n) => n + 1)}
              onClose={closeLog}
              onGo={(id, above) => {
                setStop(id);
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    const e = document.getElementById(id);
                    if (diff.current && e) glideTo(diff.current, e, above ? 0.75 : 0.2);
                  }),
                );
              }}
            />
          ) : pr && commit ? (
            <CommitView
              key={commit.oid}
              pr={pr}
              commit={commit}
              position={`${places.indexOf(stop) + 1} of ${places.length}`}
              find={find?.query ?? ''}
              onHop={hop}
              onStep={stepCommit}
              onReady={() => setLogReady((n) => n + 1)}
              onClose={closeLog}
            />
          ) : (
            pr && (
              <Diff
                key={pr.key}
                pr={pr}
                spots={spots}
                folds={folds}
                viewed={viewed}
                position={`${places.indexOf(stop) + 1} of ${places.length}`}
                onFold={onFold}
                onViewed={onViewed}
                onHop={hop}
                only={only}
                since={since}
                whole={whole}
                find={find?.query ?? ''}
                map={<Bars pr={pr} pane={diff} onJump={jump} />}
                onWhole={canShorten ? () => setWhole((x) => !x) : null}
                note={
                  past === undefined
                    ? 'Finding what changed since your review'
                    : reviewed && !past
                      ? 'GitHub no longer has the version you reviewed'
                      : ''
                }
              />
            )
          )}
        </section>
        {find && pr && (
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
        )}
        <Grip
          n={1}
          width={widths.list}
          start={300}
          min={220}
          max={480}
          onWidth={(w) => setWidths((o) => ({ ...o, list: w }))}
        />
        <Grip
          n={2}
          width={widths.brief}
          start={450}
          min={320}
          max={720}
          onWidth={(w) => setWidths((o) => ({ ...o, brief: w }))}
        />
      </main>
      {panel === 'search' && (
        <Palette
          commands={commands}
          prs={everyPr}
          onPr={(p) => {
            say(`Opening ${p.repo} #${p.number}`);
            openRef(p);
          }}
          onClose={() => setPanel(null)}
          onHelp={() => setPanel('help')}
        />
      )}
      {focus === 'asking' && (
        <FocusStart
          items={items}
          done={doneNow}
          onStart={(set) => {
            setView('queue');
            goFocus({ set, at: 0 });
          }}
          onClose={leaveFocus}
        />
      )}
      {running && !running.set[running.at] && (
        <FocusEnd focus={running} done={doneNow} left={count} onClose={leaveFocus} />
      )}
      {panel === 'preview' && pr && draft && (
        <Preview
          tags={config.tags}
          draft={draft}
          name={called(pr.key)}
          canPost={canPost}
          onPost={postDraft}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'own' && pr && acts && (
        <OwnPanel
          pr={pr}
          plan={plan?.key === pr.key ? plan.plan : undefined}
          error={plan?.error ?? ''}
          method={plan?.method ?? ''}
          onMethod={(method) => setPlan((o) => o && { ...o, method })}
          onGo={confirmOwn}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'edit' && pr && acts && (
        <EditPanel
          pr={refOf(pr.raw)}
          name={called(pr.key)}
          onClose={() => setPanel(null)}
          onSay={say}
          onSave={(edit, images) =>
            act(pr.raw, 'Saving', 'Saved', () =>
              api.editSave(refOf(pr.raw), edit, images).then((warning) => {
                if (warning) setProblem(warning);
              }),
            )
          }
        />
      )}
      {panel === 'snooze' && (
        <div
          className="veil"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPanel(null);
          }}
        >
          <div className="sheet ask" role="dialog" aria-label="Snooze">
            <h3>Snooze {bed() && isStack(bed()!) ? 'this stack' : 'this PR'}</h3>
            <p className="mid">It leaves your queue and the count, and comes back by itself. GitHub is not told.</p>
            <div className="go">
              <button type="button" className="btn bare" onClick={() => setPanel(null)}>
                Close <kbd>esc</kbd>
              </button>
              <button type="button" className="btn" onClick={() => snooze(false)}>
                Until {whenWords(new Date())} 08:00 <kbd>1</kbd>
              </button>
              <button type="button" className="btn" onClick={() => snooze(true)}>
                Until the next push <kbd>2</kbd>
              </button>
            </div>
          </div>
        </div>
      )}
      {panel === 'help' && <Help onClose={() => setPanel(null)} />}
      {panel === 'settings' && (
        <Settings
          config={config}
          onConfig={onConfig}
          status={status}
          synced={synced}
          theme={theme}
          text={text}
          code={code}
          description={description}
          onTheme={setTheme}
          onText={setText}
          onCode={setCode}
          onDescription={setDescription}
          onLogin={(on) => {
            api
              .setAtLogin(on)
              .then(() => api.status().then(setStatus))
              .catch(say);
          }}
          onAlert={() => {
            api.testAlert().catch(say);
          }}
          onTone={() => {
            api.openTone().catch(say);
          }}
          onSync={sync}
          onKeys={() => setPanel('help')}
          onClose={() => setPanel(null)}
        />
      )}
      {problem && (
        <div id="problem" role="alert">
          <span>{problem}</span>
          <button type="button" className="btn sm" onClick={() => setProblem('')}>
            Close
          </button>
        </div>
      )}
      <div id="toast" role="status" className={outbox.label || message ? 'on' : ''}>
        {outbox.label ? (
          <Fragment key={outbox.label}>
            <svg viewBox="0 0 18 18">
              <circle cx="9" cy="9" r="7" />
            </svg>
            <span>{outbox.label}</span>
            <button type="button" onClick={outbox.undo}>
              Undo <kbd>Z</kbd>
            </button>
          </Fragment>
        ) : (
          <span>{message}</span>
        )}
      </div>
    </TalkContext>
  );
}
