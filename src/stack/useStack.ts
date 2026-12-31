import { useEffect, useMemo, useRef, useState } from 'react';
import { api, refFrom, refOf, type Stack } from '../api';
import type { Sift } from '../app/useSift';
import { isStack, type View } from '../List';
import { changesKey, keyOf, nameOf, type RawPr } from '../model';
import { rowOf } from '../shell/slots';
import { type Layer, toWhole } from './whole';

export const WHOLE = rowOf('stack', 'whole');
type Opened = { raw: RawPr; view: View; known: RawPr[]; listed?: string };
type Asked = { stack?: Stack; error?: string };
/** Where a line of the whole stack is in the PR that wrote it. */
type Place = { key: string; path: string; at: number };

/** What is known before GitHub is asked: whether other PRs stand under or on this one. */
const stacked = (raw: RawPr, all: RawPr[]) => {
  const main = raw.repository.defaultBranchRef?.name;
  const near = (r: RawPr) =>
    nameOf(r.repository.owner.login, r.repository.name, 0) ===
      nameOf(raw.repository.owner.login, raw.repository.name, 0) &&
    (r.baseRefName === raw.headRefName || r.headRefName === raw.baseRefName);
  return !!raw.stack || (!!main && main !== raw.baseRefName) || all.some(near);
};

export type StackState = ReturnType<typeof useStack>;
/** The layers of the stack you are on, and the whole stack read as one change. */
export function useStack(sift: Sift) {
  const { rows, queue, moves, pane, reading } = sift;
  const { say } = sift.notices;
  /** Each stack by the PR that was asked about. */
  const [asked, setAsked] = useState<Record<string, Asked>>({});
  const [files, setFiles] = useState<Record<string, Layer | string>>({});
  /** The stack you read, by a PR in it. `listed` is its row among the PRs. Without one it gets a row under the list. */
  const [open, setOpen] = useState<Opened>();
  /** The PR whose stack was opened last. */
  const opened = useRef<RawPr>(undefined);
  /** The questions GitHub has not answered yet, so that none is asked twice. */
  const waits = useRef(new Map<string, Promise<Stack>>());
  const [going, setGoing] = useState<Place>();
  const { stack: item, setSelected } = rows;
  const listed = item && (open?.listed === item.id ? open.raw : item.prs.at(-1)!.raw);
  if (item && listed && open?.listed !== item.id)
    setOpen({ raw: listed, view: rows.view, known: item.prs.map((p) => p.raw), listed: item.id });
  const about = listed && asked[keyOf(listed)];
  const isIn = (all: RawPr[], k: string) => all.some((r) => keyOf(r) === k);
  /** Whether these layers are all that its row holds. Where a stack splits, one way up leaves out the PRs of the other. */
  const holds = (layers: RawPr[]) =>
    layers.length > 1 &&
    (open?.known ?? []).map(keyOf).every((k) => !item?.prs.some((p) => p.key === k) || isIn(layers, k));
  // When there is no one stack to read, or GitHub does not say, the map of what is in your list stands there.
  const reads =
    rows.selected === WHOLE ||
    (!!listed && (about?.stack ? holds(about.stack.layers.map((l) => l.pr)) : !about?.error));
  // An answer can take the PR out of your list that its row is named after. What you read stays, in a row of its own.
  const gone = !!open?.listed && rows.selected === `stack:${open.listed}` && !item;
  useEffect(() => {
    if (!gone) return;
    setOpen((o) => o && { ...o, listed: undefined });
    setSelected(WHOLE);
  }, [gone, setSelected]);
  const at = useRef(rows.selected);
  at.current = rows.selected;

  const raw = reads ? open?.raw : (rows.pr?.raw ?? listed);
  const shows = !!raw && (reads || !!listed || stacked(raw, queue.wanted));
  const key = raw && keyOf(raw);
  const ask = (r: RawPr) => {
    const k = keyOf(r);
    const answer =
      waits.current.get(k) ??
      api
        .stackLayers(refOf(r))
        .finally(() => waits.current.delete(k))
        .then(
          (stack) => {
            setAsked((o) => ({ ...o, [k]: { stack } }));
            return stack;
          },
          (e) => {
            // What was known stays on screen.
            setAsked((o) => ({ ...o, [k]: { ...o[k], error: String(e) } }));
            throw e;
          },
        );
    waits.current.set(k, answer);
    return answer;
  };
  useEffect(() => {
    if (!raw || !shows) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- every news from GitHub can bring a new layer
    const t = setTimeout(() => ask(raw).catch(() => {}), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [key, shows, queue.queue]);

  /** The PRs of its stack that are in your lists. */
  const knownWith = (r: RawPr) => {
    const item = [...queue.items, ...queue.mine].find((i) => i.prs.some((p) => p.key === keyOf(r)));
    return item?.prs.map((p) => p.raw) ?? [r];
  };
  const read = (r: RawPr) => {
    const from = at.current;
    const go = () => {
      setOpen({ raw: r, view: rows.view, known: knownWith(r) });
      opened.current = r;
      at.current = WHOLE;
      moves.select(WHOLE);
    };
    const alone = (s: Stack) =>
      s.layers.length > 1
        ? ''
        : s.forks
          ? 'More than one PR stands on this one, so there is no one stack to read'
          : `No other open PR is stacked with this one. It goes into ${s.base}.`;
    const known = asked[keyOf(r)]?.stack;
    if (known && shows) return alone(known) ? say(alone(known)) : go();
    if (!shows || !from) {
      // It most likely stands alone, so it is not opened before that is known.
      ask(r).then((s) => {
        if (at.current === from) alone(s) ? say(alone(s)) : go();
      }, say);
      return;
    }
    const before = open;
    const back = (why: string) => {
      if (opened.current !== r) return;
      opened.current = before?.raw;
      setOpen(before);
      if (at.current !== WHOLE) return;
      moves.select(from);
      say(why);
    };
    go();
    ask(r).then(
      (s) => alone(s) && back(alone(s)),
      (e) => back(String(e)),
    );
  };

  const whole = open && asked[keyOf(open.raw)]?.stack;
  /** A merged layer is already in the code that the others change. */
  const layers = useMemo(() => whole?.layers.filter((l) => l.pr.state === 'OPEN') ?? [], [whole]);
  const wants = reads ? layers.map((l) => changesKey(l.pr)).join(' ') : '';
  useEffect(() => {
    if (!wants) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- `wants` names every version that is needed
    const missing = layers.filter((l) => typeof files[changesKey(l.pr)] !== 'object');
    void Promise.all(
      missing.map(({ pr }) =>
        api.stackFiles(pr).then(
          (f) => [changesKey(pr), f] as const,
          (e) => [changesKey(pr), String(e)] as const,
        ),
      ),
    ).then((found) => {
      // Asked twice, the one that fails never takes the place of what is there.
      const news = (o: typeof files) => found.filter(([k, f]) => typeof f === 'object' || typeof o[k] !== 'object');
      if (found.length) setFiles((o) => ({ ...o, ...Object.fromEntries(news(o)) }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [wants]);
  const failed = layers.map((l) => files[changesKey(l.pr)]).find((f) => typeof f === 'string');
  const change = useMemo(() => {
    const all = layers.map((l) => files[changesKey(l.pr)]).filter((f) => typeof f === 'object');
    return all.length && all.length === layers.length ? toWhole(all) : undefined;
  }, [layers, files]);
  // The way through the changes is read from the page, so it is looked for again once they are drawn.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only a new change on screen brings new places
    if (reads && change) pane.onArrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new change on screen brings new places
  }, [reads, change]);

  const goLayer = (k: string) =>
    moves.openRef(refFrom(k), null, (key ? asked[key]?.stack : undefined)?.layers.find((l) => keyOf(l.pr) === k)?.pr);
  /** To a line in the PR that wrote it, where you can comment on it. */
  const goLine = (place: Place) => {
    setGoing(place);
    goLayer(place.key);
  };
  useEffect(() => {
    if (!going || reads) return;
    if (rows.pr?.key !== going.key) return setGoing(undefined);
    if (!rows.pr.files) return;
    setGoing(undefined);
    // A place in the patch is written with four digits on the page.
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- it goes there once, when that PR and its files are there
    reading.jump(going.path, Math.max(going.at - 0.0001, 0.00001));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [going, reads, rows.pr?.key, rows.pr?.files]);

  /** Back to a stack as you read it before: to its row in the list, or to one of its own when that is gone. */
  const backTo = (was: Opened) => {
    const listed = queue.items.some((i) => isStack(i) && i.id === was.listed) ? was.listed : undefined;
    setOpen({ ...was, listed });
    const to = listed ? `stack:${listed}` : WHOLE;
    if (rows.selected !== to) moves.select(to);
  };

  return {
    raw: shows ? raw : undefined,
    asked: key ? asked[key] : undefined,
    known: shows ? knownWith(raw) : [],
    reads,
    /** `whole` is there once GitHub has named every layer. */
    open: open && { ...open, whole },
    /** The same, to come back to. */
    opened: open,
    layers,
    change,
    /** The files of one layer, once `change` is there. */
    filesOf: (pr: RawPr) => {
      const f = files[changesKey(pr)];
      return typeof f === 'object' ? f.files : [];
    },
    error: failed,
    /** Reads the stack of the PR you are on as one change. */
    readWhole: () => {
      if (raw && !reads) read(raw);
    },
    canRead: !!raw && !reads,
    goLine,
    goLayer,
    backTo,
  };
}
