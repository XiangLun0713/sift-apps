import { useEffect, useState } from 'react';
import { api, type BranchLook, type Pushed } from '../../api';
import type { Sift } from '../../app/useSift';
import { sheetOf } from '../../feature';
import { keyOf, type RawPr } from '../../model';
import { keyOfBranch } from '../branch';
import type { Open } from '../useOpen';
import {
  canStack,
  chainOf,
  cutAt,
  firstWords,
  type Layer,
  layersOfPrs,
  repoOf,
  stepsOf,
  whyWhole,
  type Words,
} from './plan';
import { useRun } from './useRun';

/** The row of the stack that is being made. */
export const MAKING = 'stack';
export type Way = 'branch' | 'prs';
type Look = BranchLook | string;

export type Stacking = ReturnType<typeof useStacking>;
/** Making a stack: from one branch that is cut between its commits, or from PRs of yours that are open already. */
export function useStacking(sift: Sift, own: Open) {
  const { queue, rows, sheet, config } = sift;
  const running = useRun(sift, MAKING);
  const [shows, setShows] = useState(false);
  const [way, setWay] = useState<Way>('branch');
  /** Choosing, or looking over the whole result. */
  const [stage, setStage] = useState<'choose' | 'look'>('choose');
  const [branch, setBranch] = useState('');
  const [cuts, setCuts] = useState<string[]>([]);
  /** What you wrote for a layer, by its last commit. */
  const [words, setWords] = useState<Record<string, Partial<Words>>>({});
  const [draft, setDraft] = useState(true);
  const [repo, setRepo] = useState('');
  /** The PRs you took, the bottom one first. */
  const [taken, setTaken] = useState<string[]>([]);
  const [looks, setLooks] = useState<Record<string, Look>>({});
  /** What is wrong with each name, for the names that were asked about. */
  const [names, setNames] = useState<{ asked: string; said: string[] | string }>();
  const [joins, setJoins] = useState<boolean | string>();

  const pushed = own.all.filter((b) => !own.isSent(b));
  const at = pushed.find((b) => keyOfBranch(b.at) === branch);
  const whole = at && own.lookOf(at);
  const why = whole ? whyWhole(whole) : '';

  const prs = canStack(
    queue.mine.flatMap((i) => i.prs.map((p) => p.raw)),
    queue.me,
  );
  const repos = [...new Set(prs.map(repoOf))].filter((r) => prs.filter((p) => repoOf(p) === r).length > 1);
  const here = prs.filter((p) => repoOf(p) === repo);
  const chosen = taken.flatMap((k) => here.find((p) => keyOf(p) === k) ?? []);

  const cut = whole && !why ? cutAt(whole.commits, cuts) : [];
  const ofBranch = (b: Pushed, look: BranchLook): Layer[] => {
    const all = cut.map((commits, i) => {
      const { oid } = commits.at(-1)!;
      return { oid, ...firstWords(commits, i, cut.length, b.at.branch, look.template), ...words[oid] };
    });
    return all.map(({ oid, name, title, body }, i) => {
      const below = all[i - 1];
      const top = i === all.length - 1;
      return {
        id: oid,
        branch: top ? b.at.branch : name.trim(),
        commit: oid,
        base: below ? below.name.trim() : own.baseOf(b),
        from: below?.oid ?? own.baseOf(b),
        title,
        body,
      };
    });
  };
  const layers = way === 'prs' ? layersOfPrs(chosen) : at && whole ? ofBranch(at, whole) : [];
  const place =
    way === 'prs' ? chosen[0] && { owner: chosen[0].repository.owner.login, repo: chosen[0].repository.name } : at?.at;
  const open = shows && sheet.panel === sheetOf('open');
  const looking = open && stage === 'look' && !!place;

  // It is another one once Sift finds that the branch stands on an open PR, and then its commits are asked for again.
  const ground = at && own.baseOf(at);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each branch you choose and its target
    if (open && at && !whole) own.bring(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each branch you choose and its target
  }, [open, branch, !at, ground]);
  // Each layer is compared with the one below it, so that its size is the one the PR will have.
  const wants = looking ? layers.map((l) => `${l.commit} into ${l.from}`).join('\n') : '';
  useEffect(() => {
    if (!wants || !place) return;
    let live = true;
    for (const l of layers) {
      const put = (look: Look) => {
        if (live) setLooks((o) => ({ ...o, [`${l.commit} into ${l.from}`]: look }));
      };
      // A new name need not be one that git allows yet, and the code is the same under the old one.
      // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- `wants` names every comparison that is needed
      const branch = at && way === 'branch' ? at.at.branch : l.branch;
      api
        .lookAtBranch({ at: { owner: place.owner, repo: place.repo, branch }, commit: l.commit }, l.from)
        .then(put, (e) => put(String(e)));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `wants` names every comparison that is needed
  }, [wants]);
  const fresh = looking && way === 'branch' ? layers.slice(0, -1).map((l) => l.branch) : [];
  const wantsNames = fresh.join('\n');
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each set of names
    if (!wantsNames || !at) return;
    let live = true;
    const put = (said: string[] | string) => {
      if (live) setNames({ asked: wantsNames, said });
    };
    const t = setTimeout(() => api.checkNames(at.at, wantsNames.split('\n')).then(put, (e) => put(String(e))), 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each set of names
  }, [wantsNames]);
  const wantsJoin = looking && config.stacks ? `${place.owner}/${place.repo}` : '';
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each repository
    if (!wantsJoin || !place) return;
    let live = true;
    setJoins(undefined);
    api.canJoin({ owner: place.owner, repo: place.repo, number: 0 }).then(
      (can) => live && setJoins(can),
      (e) => live && setJoins(String(e)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each repository
  }, [wantsJoin]);

  const lookOf = (l: Layer) => looks[`${l.commit} into ${l.from}`];
  /** What is wrong with the name of a layer. Undefined until GitHub has said it. */
  const nameOf = (i: number): string | undefined => {
    if (way === 'prs' || i >= fresh.length) return '';
    const name = fresh[i]!;
    if (!name) return 'Give the branch a name';
    if (layers.some((l, j) => j !== i && l.branch === name)) return 'Two layers have this name';
    if (names?.asked !== wantsNames) return undefined;
    return typeof names.said === 'string' ? names.said : names.said[i];
  };
  const steps = place && layers.length > 1 ? stepsOf(place, layers, draft, config.stacks && joins === true) : [];
  const good = (l: Layer, i: number) => {
    const look = lookOf(l);
    return typeof look === 'object' && !!look.commits.length && !!l.title.trim() && nameOf(i) === '';
  };
  const ready =
    running.free && steps.length > 0 && layers.every(good) && (!config.stacks || joins !== undefined) && looking;

  const show = (w: Way) => {
    setWay(w);
    setStage('choose');
    setShows(true);
    sheet.setPanel(sheetOf('open'));
  };
  const chooseRepo = (r: string) => {
    setRepo(r);
    const from = rows.pr && prs.find((p) => keyOf(p) === rows.pr!.key && repoOf(p) === r);
    const chain = from ? chainOf(from, prs) : [];
    setTaken(chain.length > 1 ? chain.map(keyOf) : []);
  };
  const chooseBranch = (key: string) => {
    if (key !== branch) setCuts([]);
    setBranch(key);
  };
  const fromBranch = (b?: Pushed) => {
    const next = b ?? own.at ?? pushed[0];
    chooseBranch(next ? keyOfBranch(next.at) : '');
    show('branch');
  };
  const fromPrs = () => {
    const now = rows.pr && repoOf(rows.pr.raw);
    // What you put in order stays, unless you come from another PR.
    const stays = chosen.length > 1 && (!now || chosen.some((p) => keyOf(p) === rows.pr!.key));
    if (!stays) chooseRepo(repos.find((r) => r === now) ?? repos[0] ?? '');
    show('prs');
  };
  return {
    running,
    shows,
    hide: () => setShows(false),
    way,
    stage,
    draft,
    setDraft,
    fromBranch,
    fromPrs,
    /** Whether there is anything to make a stack from. */
    canPrs: repos.length > 0,
    pushed,
    at,
    whole,
    why,
    cuts,
    cut,
    chooseBranch,
    failed: at && !whole ? own.errorOf(at) : '',
    toggleCut: (oid: string) => setCuts((o) => (o.includes(oid) ? o.filter((x) => x !== oid) : [...o, oid])),
    repos,
    repo,
    chooseRepo,
    /** Those you took from the bottom up, then the others. */
    offered: [...chosen, ...here.filter((p) => !chosen.includes(p))],
    chosen,
    take: (r: RawPr) => {
      const k = keyOf(r);
      setTaken((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
    },
    move: (r: RawPr, by: 1 | -1) => {
      const all = chosen.map(keyOf);
      const from = all.indexOf(keyOf(r));
      const to = from + by;
      if (from < 0 || to < 0 || to >= all.length) return;
      [all[from], all[to]] = [all[to]!, all[from]!];
      setTaken(all);
    },
    layers,
    lookOf,
    nameOf,
    joins,
    steps,
    write: (l: Layer, w: Partial<Words>) => setWords((o) => ({ ...o, [l.id]: { ...o[l.id], ...w } })),
    canLook: layers.length > 1,
    ready,
    look: () => {
      if (layers.length < 2) return;
      // GitHub may have moved on since the last look.
      setLooks({});
      setNames(undefined);
      setStage('look');
    },
    back: () => setStage('choose'),
    make: () => {
      if (!ready || !place) return;
      const known = way === 'prs';
      const { owner, repo: name } = place;
      const numbers = chosen.map((p) => p.number);
      sheet.setPanel(null);
      running.begin({ owner, repo: name, steps, prs: known ? numbers : [], known });
    },
  };
}
