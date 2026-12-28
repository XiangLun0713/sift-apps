import { useEffect, useMemo, useRef, useState } from 'react';
import { api, refFrom, refOf, type Stack } from '../api';
import type { Sift } from '../app/useSift';
import { fileKey, keyOf, nameOf, type RawPr } from '../model';
import { rowOf } from '../shell/slots';
import { type Layer, toWhole } from './whole';

export const WHOLE = rowOf('stack', 'whole');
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
  /** The stack in the row under the list, by a PR in it. */
  const [open, setOpen] = useState<{ raw: RawPr; view: typeof rows.view }>();
  const [going, setGoing] = useState<Place>();
  const reads = rows.selected === WHOLE;
  const at = useRef(rows.selected);
  at.current = rows.selected;

  const raw = reads ? open?.raw : (rows.pr?.raw ?? rows.stack?.prs.at(-1)?.raw);
  const shows = !!raw && (reads || !!rows.stack || stacked(raw, queue.wanted));
  const key = raw && keyOf(raw);
  const ask = (r: RawPr) =>
    api.stackLayers(refOf(r)).then(
      (stack) => {
        setAsked((o) => ({ ...o, [keyOf(r)]: { stack } }));
        return stack;
      },
      (e) => {
        // What was known stays on screen.
        setAsked((o) => ({ ...o, [keyOf(r)]: { ...o[keyOf(r)], error: String(e) } }));
        throw e;
      },
    );
  useEffect(() => {
    if (!raw || !shows) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- every news from GitHub can bring a new layer
    const t = setTimeout(() => ask(raw).catch(() => {}), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [key, shows, queue.queue]);

  const read = (r: RawPr) => {
    const from = at.current;
    const go = () => {
      setOpen({ raw: r, view: rows.view });
      moves.select(WHOLE);
    };
    const open = (s: Stack) => {
      if (s.layers.length > 1) go();
      else if (s.forks) say('More than one PR stands on this one, so there is no one stack to read');
      else say(`No other open PR is stacked with this one. It goes into ${s.base}.`);
    };
    const known = asked[keyOf(r)]?.stack;
    if (known && shows) return open(known);
    ask(r).then((s) => {
      if (at.current === from) open(s);
    }, say);
  };

  const whole = open && asked[keyOf(open.raw)]?.stack;
  /** A merged layer is already in the code that the others change. */
  const layers = useMemo(() => whole?.layers.filter((l) => l.pr.state === 'OPEN') ?? [], [whole]);
  const wants = reads ? layers.map((l) => fileKey(l.pr)).join(' ') : '';
  useEffect(() => {
    if (!wants) return;
    let live = true;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- `wants` names every version that is needed
    const missing = layers.filter((l) => typeof files[fileKey(l.pr)] !== 'object');
    void Promise.all(
      missing.map(({ pr }) =>
        api.stackFiles(pr).then(
          (f) => [fileKey(pr), f] as const,
          (e) => [fileKey(pr), String(e)] as const,
        ),
      ),
    ).then((found) => {
      if (live && found.length) setFiles((o) => ({ ...o, ...Object.fromEntries(found) }));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [wants]);
  const failed = layers.map((l) => files[fileKey(l.pr)]).find((f) => typeof f === 'string');
  const change = useMemo(() => {
    const all = layers.map((l) => files[fileKey(l.pr)]).filter((f) => typeof f === 'object');
    return all.length && all.length === layers.length ? toWhole(all) : undefined;
  }, [layers, files]);
  // The way through the changes is read from the page, so it is looked for again once they are drawn.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only a new change on screen brings new places
    if (reads && change) pane.onArrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new change on screen brings new places
  }, [reads, change]);

  /** To a line in the PR that wrote it, where you can comment on it. */
  const goLine = (place: Place) => {
    setGoing(place);
    moves.openRef(refFrom(place.key));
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

  return {
    raw: shows ? raw : undefined,
    asked: key ? asked[key] : undefined,
    reads,
    open: open && whole ? { ...open, whole } : undefined,
    layers,
    change,
    error: failed,
    /** Reads the stack of the PR you are on as one change. */
    readWhole: () => {
      if (raw && !reads) read(raw);
    },
    canRead: !!raw && !reads,
    goLine,
    goLayer: (k: string) => moves.openRef(refFrom(k)),
  };
}
