import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type PrRef, type Rating, refFrom, type Truer, type Weighed } from '../api';
import type { Sift } from '../app/useSift';
import { rulesOf } from '../config';
import { foundBy } from '../judgement/script';
import { owned } from '../links/owned';
import { called, fileKey, nameOf, type Pr, type RawPr } from '../model';
import { rate } from '../risk';
import { useSetting } from '../settings';
import { idOf, inOrder, worthAsking } from './record';

/** Passing a PR on the way to another should not cost a question. */
const STAY = 1500;

export type Trial = { done: number; of: number; running: boolean; left: string[] };
export type WeighState = ReturnType<typeof useWeigh>;
/** Asks for a second judgement of risk while you have it on. What comes of it goes to your record and nowhere else. */
export function useWeigh({ config, claude: { ai }, queue: { items, checked }, rows: { pr }, scripts }: Sift) {
  const [on, setOn] = useSetting('weigh', false);
  const live = ai && on;
  /** Looked at before each question, because a round takes minutes and you can turn it off meanwhile. */
  const may = useRef(live);
  may.current = live;
  const every = config.reading === 'all';
  const [all, setAll] = useState<Weighed[]>();
  const [problem, setProblem] = useState('');
  /** Goes up with each new answer. */
  const [learnt, setLearnt] = useState(0);
  /** The versions asked about since the start, also those that failed, so that no failure costs again and again. */
  const tried = useRef(new Set<string>());
  const failed = (e: unknown) => setProblem(String(e));

  /** The check at which an hour that is off stopped the round. The next one tries again. */
  const [held, setHeld] = useState<number>();
  const newest = useRef(checked);
  newest.current = checked;
  const waits = held === checked;

  /** Says whether it worked. `alone` is for a question that you did not ask for. */
  const ask = async (raw: RawPr, first: Rating, alone: boolean) => {
    tried.current.add(fileKey(raw));
    try {
      if (!(await api.weigh(raw, first, alone))) {
        tried.current.delete(fileKey(raw));
        setHeld(newest.current);
        return false;
      }
      setProblem('');
      setLearnt((n) => n + 1);
      return true;
    } catch (e) {
      failed(e);
      return false;
    }
  };
  const askAbout = (p: Pr, alone: boolean) => ask(p.raw, { risk: p.risk!, why: p.why }, alone);
  const due = (p: Pr) =>
    !p.own && p.raw.state === 'OPEN' && p.risk && worthAsking(p.files) && !tried.current.has(fileKey(p.raw));

  // One at a time. After a failure the rest wait for the next news, because Claude itself may be out of reach.
  const busy = useRef(false);
  useEffect(() => {
    if (!live || !every || waits || busy.current) return;
    busy.current = true;
    void (async () => {
      for (const p of items.flatMap((i) => i.prs)) {
        if (!may.current) break;
        // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- both only read what is newest
        if (due(p) && !(await askAbout(p, true))) break;
      }
      busy.current = false;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a round starts with news about your PRs, or when you turn it on
  }, [items, live, every, waits]);

  const here = live && pr && due(pr) ? fileKey(pr.raw) : '';
  useEffect(() => {
    if (!here || !pr) return;
    const t = setTimeout(() => {
      // The round may have been faster.
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- one question for each version, so news about the same code must not start the wait again
      if (due(pr)) void askAbout(pr, false);
    }, STAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each version of the code
  }, [here]);

  const load = useCallback((afresh: boolean) => {
    api.weighed().then(
      (now) => setAll((old) => inOrder(afresh ? [] : (old ?? []), now)),
      (e) => setProblem(String(e)),
    );
  }, []);
  /** Your word on one of them. The same again takes it back. */
  const decide = (w: Weighed, who: Truer) => {
    const truer = w.truer === who ? null : who;
    const put = (to: Truer | null) => setAll((old) => old?.map((x) => (idOf(x) === idOf(w) ? { ...x, truer: to } : x)));
    put(truer);
    api.setTruer(refFrom(w.pr), w.code, truer).catch((e) => {
      put(w.truer);
      failed(e);
    });
  };

  const [trial, setTrial] = useState<Trial | null>(null);
  const stopped = useRef(false);
  /** Runs it on past PRs that you name. Each is a question to Claude, unless its code was asked about before. */
  const tryOn = async (prs: PrRef[]) => {
    stopped.current = false;
    const left: string[] = [];
    const say = (done: number, running: boolean) => setTrial({ done, of: prs.length, running, left: [...left] });
    say(0, true);
    let done = 0;
    for (const ref of prs) {
      if (stopped.current || !may.current) break;
      const name = called(nameOf(ref.owner, ref.repo, ref.number));
      try {
        if (!owned(config, ref)) throw 'not in a repository you allow';
        const raw = await api.one(ref);
        if (!raw) throw 'not found';
        const files = await api.files(raw);
        if (!worthAsking(files)) throw 'no code in it';
        const found = foundBy(scripts.all, `${ref.owner}/${ref.repo}`, files);
        if (stopped.current || !may.current) break;
        await api.weigh(raw, rate(files, rulesOf(config), found), false);
        setLearnt((n) => n + 1);
      } catch (e) {
        left.push(`${name}: ${e}`);
      }
      say(++done, true);
    }
    say(done, false);
  };
  return {
    ai,
    on,
    setOn,
    live,
    every,
    all,
    problem,
    learnt,
    load,
    decide,
    trial,
    tryOn,
    stop: () => {
      stopped.current = true;
    },
  };
}
