import { useEffect, useRef, useState } from 'react';
import { aiOf, asks, type JobId, whoDoes } from '../ai/services';
import { api, type BranchLook, type Pushed, type Questions, type Reviewer } from '../api';
import type { Sift } from '../app/useSift';
import { rulesOf } from '../config';
import { sheetOf } from '../feature';
import { type Image, used } from '../mention';
import { nameOf, type Pr, toPr } from '../model';
import { keep } from '../same';
import { useSetting } from '../settings';
import { rowOf } from '../shell/slots';
import { askedBefore, firstWords, keyOfBranch, rawOf, standsOn, versionOf } from './branch';

export const ID = 'open';
type Words = { title: string; body: string };
/** What you wrote and chose. What you left alone is missing. */
type Yours = Partial<Words> & { asked?: Reviewer[]; ready?: boolean; images?: Image[] };
/** Something Claude was asked for: on its way, there, or refused. */
export type Said<T> = { busy: true; since: number } | { said: T } | { error: string };
type By<T> = Record<string, T>;

export type Open = ReturnType<typeof useOpen>;
/** The branches you pushed that have no PR, and the PR you are writing for one. */
export function useOpen({ config, queue, rows, moves, sheet, notices, pane }: Sift) {
  const { me, checked, mine } = queue;
  const { say, setProblem, outbox } = notices;
  const [branches, setBranches] = useState<Pushed[]>([]);
  const [hidden, setHidden] = useSetting<string[]>('hidden-branches', []);
  const [bases, setBases] = useState<By<string>>({});
  const [looks, setLooks] = useState<By<BranchLook | string>>({});
  const [yours, setYours] = useState<By<Yours>>({});
  const [words, setWords] = useState<By<Said<Words>>>({});
  const [checks, setChecks] = useState<By<Said<Questions>>>({});
  /** Branches you have just opened, with what their row says until GitHub shows the PR. */
  const [sent, setSent] = useState<By<string>>({});
  const [writing, setWriting] = useState('');
  /** The new PR to go to once it is in the list. */
  const [going, setGoing] = useState('');

  const latest = useRef(rows.selected);
  latest.current = rows.selected;

  const wanted = rows.view === 'mine' || sheet.panel === 'search';
  const asked = useRef('');
  useEffect(() => {
    const round = `${me} ${checked}`;
    if (!wanted || !me || asked.current === round) return;
    asked.current = round;
    api.pushedBranches(me).then((next) => setBranches((old) => keep(old, next)), say);
  }, [wanted, me, checked, say]);

  const all = branches.filter((b) => !hidden.includes(versionOf(b)));
  const at = all.find((b) => rowOf(ID, keyOfBranch(b.at)) === rows.selected);
  const baseOf = (b: Pushed) => bases[keyOfBranch(b.at)] ?? b.base;
  const idOf = (b: Pushed) => `${versionOf(b)} into ${baseOf(b)}`;
  const id = at && idOf(at);
  const raws = mine.flatMap((i) => i.prs.map((p) => p.raw));
  /** Gets what is on a branch. One that stands on an open PR of yours goes into that. */
  const bring = (b: Pushed, base = baseOf(b)) => {
    const key = keyOfBranch(b.at);
    const put = (look: BranchLook | string) => setLooks((o) => ({ ...o, [`${versionOf(b)} into ${base}`]: look }));
    api.lookAtBranch(b, base).then(
      (look) => {
        const below = key in bases ? undefined : standsOn(b, look, raws);
        if (!below) return put(look);
        setBases((o) => ({ ...o, [key]: below }));
      },
      (e) => put(String(e)),
    );
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each version of the branch you go to
    if (!at || !id || (id in looks && typeof looks[id] !== 'string')) return;
    const t = setTimeout(() => bring(at), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [id]);
  const known = id ? looks[id] : undefined;
  const checkedNow = id && checks[id];
  // The way through the changes is read from the page, so it is looked for again once they are drawn.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only new changes or questions on screen bring new places
    if (known) pane.onArrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [known, checkedNow]);
  useEffect(() => {
    if (!going || !mine.some((i) => i.id === going)) return;
    setGoing('');
    moves.select(going);
  }, [going, mine, moves]);

  const lookOf = (b: Pushed) => {
    const look = looks[idOf(b)];
    return typeof look === 'object' ? look : undefined;
  };
  const prOf = (b: Pushed): Pr | undefined => {
    const look = lookOf(b);
    return look?.files ? toPr(rawOf(b, baseOf(b), look, me), me, look.files, rulesOf(config)) : undefined;
  };
  /** Under who said it, so words never stand under the name of another. */
  const saidOf = (job: JobId, b: Pushed) => `${idOf(b)} ${whoDoes(aiOf(config), job) ?? ''}`;
  /** Asks your AI once for each version. A refusal can be tried again. */
  const askAi = <T>(
    job: JobId,
    b: Pushed,
    known: By<Said<T>>,
    put: (id: string, s: Said<T>) => void,
    ask: () => Promise<T>,
  ) => {
    const id = saidOf(job, b);
    const before = known[id];
    if (!asks(config, job) || !lookOf(b)?.files?.length || (before && !('error' in before))) return;
    put(id, { busy: true, since: Date.now() });
    ask().then(
      (said) => put(id, { said }),
      (e) => put(id, { error: String(e) }),
    );
  };
  const change = (b: Pushed, y: Yours) =>
    setYours((o) => ({ ...o, [keyOfBranch(b.at)]: { ...o[keyOfBranch(b.at)], ...y } }));
  /** The words in the sheet. Empty and `waits` while Claude writes, unless you began yourself. */
  const textOf = (b: Pushed) => {
    const { title, body, images = [] } = yours[keyOfBranch(b.at)] ?? {};
    const by = words[saidOf('write', b)];
    const waits = !!by && 'busy' in by && title === undefined;
    const claudes = by && 'said' in by ? by.said : undefined;
    const look = lookOf(b);
    const start = claudes ?? (look && !waits ? firstWords(b, look) : { title: '', body: '' });
    return {
      title: title ?? start.title,
      body: body ?? start.body,
      images,
      waits,
      claudes: !!claudes && title === undefined,
      error: by && 'error' in by ? by.error : '',
    };
  };
  const isSent = (b: Pushed) => sent[versionOf(b)];
  const askedOf = (b: Pushed) => yours[keyOfBranch(b.at)]?.asked ?? [];
  const canSend = (b: Pushed) => !isSent(b) && !!lookOf(b)?.commits.length && !!textOf(b).title.trim();
  return {
    /** Whether it can be checked by the AI that reads. */
    ai: asks(config, 'read'),
    all,
    at,
    error: typeof known === 'string' ? known : '',
    baseOf,
    setBase: (b: Pushed, base: string) => setBases((o) => ({ ...o, [keyOfBranch(b.at)]: base.trim() })),
    lookOf,
    bring,
    errorOf: (b: Pushed) => {
      const look = looks[idOf(b)];
      return typeof look === 'string' ? look : '';
    },
    prOf,
    textOf,
    choose: change,
    /** From your first letter on both fields are yours, so nothing that arrives later can take their place. */
    type: (b: Pushed, t: Partial<Words>) => {
      const { title, body } = textOf(b);
      change(b, { title, body, ...t });
    },
    addImage: (b: Pushed, image: Image) => change(b, { images: [...textOf(b).images, image] }),
    /** Your own start in place of Claude's words. */
    startMyself: (b: Pushed) => {
      const look = lookOf(b);
      if (look) change(b, firstWords(b, look));
    },
    askedOf,
    suggested: (b: Pushed) =>
      askedBefore(b.at, raws, me).filter((r) => !askedOf(b).some((x) => x.name === r.name && x.team === r.team)),
    ready: (b: Pushed) => yours[keyOfBranch(b.at)]?.ready ?? true,
    isSent,
    canSend,
    writing: all.find((b) => keyOfBranch(b.at) === writing),
    write: (b: Pushed) => {
      const look = lookOf(b);
      if (!look?.commits.length || isSent(b)) return;
      setWriting(keyOfBranch(b.at));
      sheet.setPanel(sheetOf(ID));
      if (yours[keyOfBranch(b.at)]?.title !== undefined) return;
      const raw = rawOf(b, baseOf(b), look, me);
      const commits = look.commits.map((c) => c.text);
      askAi(
        'write',
        b,
        words,
        (id, s) => setWords((o) => ({ ...o, [id]: s })),
        () => api.writeWords(raw, commits, look.template),
      );
    },
    checkOf: (b: Pushed) => checks[saidOf('read', b)],
    /** The questions a reviewer would get, before there is one. */
    check: (b: Pushed) => {
      const look = lookOf(b);
      if (!look) return;
      const raw = rawOf(b, baseOf(b), look, me);
      askAi(
        'read',
        b,
        checks,
        (id, s) => setChecks((o) => ({ ...o, [id]: s })),
        () => api.questions(raw, true, [], 'once'),
      );
    },
    hide: (b: Pushed) => {
      setHidden((o) => [...o, versionOf(b)].slice(-100));
      if (at === b) rows.setSelected(null);
      say('Hidden until you push to it again');
    },
    go: (b: Pushed) => {
      rows.setView('mine');
      moves.select(rowOf(ID, keyOfBranch(b.at)));
    },
    send: (b: Pushed) => {
      const { title, body, images, waits } = textOf(b);
      if (waits || !canSend(b)) return;
      const version = versionOf(b);
      const who = askedOf(b);
      const pr = {
        commit: b.commit,
        base: baseOf(b),
        title: title.trim(),
        body,
        draft: !(yours[keyOfBranch(b.at)]?.ready ?? true),
        people: who.filter((r) => !r.team).map((r) => r.name),
        teams: who.filter((r) => r.team).map((r) => r.name),
        images: used(body, images),
      };
      const mark = (said: string) => setSent((o) => ({ ...o, [version]: said }));
      sheet.setPanel(null);
      setProblem('');
      mark('opening');
      outbox.queue({
        label: `Opening a PR from ${b.at.branch}`,
        back: () => setSent(({ [version]: _, ...rest }) => rest),
        send: () =>
          api.openPullRequest(b.at, pr).then(({ number, warning }) => {
            mark(`opened as #${number}`);
            if (warning) setProblem(warning);
            else say(`Opened #${number}`);
            if (latest.current === rowOf(ID, keyOfBranch(b.at))) setGoing(nameOf(b.at.owner, b.at.repo, number));
            api.checkNow().catch(say);
          }),
      });
    },
  };
}
