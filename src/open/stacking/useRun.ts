import { useEffect, useRef } from 'react';
import { api } from '../../api';
import type { Sift } from '../../app/useSift';
import { owned } from '../../links/owned';
import { nameOf } from '../../model';
import { useSetting } from '../../settings';
import { rowOf } from '../../shell/slots';
import { count, type Run, type Step } from './plan';

const CLOSED = 'Sift was closed before it was done.';

/** Does one step, and gives the number of the PR it opened, if any. */
async function make(step: Step, prs: number[]): Promise<number | undefined> {
  switch (step.do) {
    case 'branch':
      return void (await api.makeBranch(step.at, step.tip, step.name, step.commit));
    case 'open':
      return (await api.openLayer(step.at, step.pr)).number;
    case 'target':
      return void (await api.setTarget(step.pr, step.commit, step.was, step.base));
    case 'join':
      return void (await api.joinStack(step.at, prs));
  }
}

/** Makes a stack step by step. It stops at the first step that fails, and never takes back what is made. */
export function useRun({ config, queue, rows, moves, notices }: Sift, row: string) {
  const { say, setProblem, outbox } = notices;
  // Kept, so that what was half made when Sift closed can still be finished.
  const [kept, setKept] = useSetting<Run | null>('stack-being-made', null);
  /** The one this window is at work on. */
  const alive = useRef(0);
  const run =
    kept && owned(config, { owner: kept.owner, repo: kept.repo, number: 0 })
      ? (kept.state === 'waits' || kept.state === 'runs') && alive.current !== kept.id
        ? { ...kept, state: 'stopped' as const, why: CLOSED }
        : kept
      : undefined;
  const id = rowOf('open', row);
  const { mine } = queue;
  const selected = useRef(rows.selected);
  selected.current = rows.selected;

  const ended = run?.state === 'done' ? run : undefined;
  useEffect(() => {
    if (!ended) return;
    const names = ended.prs.map((n) => nameOf(ended.owner, ended.repo, n));
    const items = names.map((n) => mine.find((i) => i.prs.some((p) => p.key === n)));
    if (items.some((i) => !i)) return;
    setKept(null);
    if (selected.current === id) moves.select(names[0]!);
  }, [ended, mine, moves, id, setKept]);

  const work = async (from: Run) => {
    let now: Run = { ...from, state: 'runs', why: '' };
    const put = (change: Partial<Run>) => {
      now = { ...now, ...change };
      setKept(now);
    };
    put({});
    try {
      for (const step of now.steps.slice(now.done)) {
        // eslint-disable-next-line no-await-in-loop -- each step needs what the one before it made
        const made = await make(step, now.prs);
        put({ done: now.done + 1, prs: made ? [...now.prs, made] : now.prs });
      }
      put({ state: 'done' });
      say(`The stack of ${count(now.prs.length, 'PR')} is there`);
    } catch (e) {
      put({ state: 'stopped', why: String(e) });
      setProblem(`The stack is not finished. ${e}`);
    }
    api.checkNow().catch(say);
  };
  /** Five seconds to undo, then the first step that is not done. */
  const start = (next: Run, back: () => void) => {
    alive.current = next.id;
    setProblem('');
    setKept({ ...next, state: 'waits', why: '' });
    outbox.queue({ label: next.done ? 'Going on with the stack' : 'Making the stack', back, send: () => work(next) });
  };
  return {
    run,
    /** Whether another one can be started. */
    free: !run || run.state === 'done',
    begin: (r: Pick<Run, 'owner' | 'repo' | 'steps' | 'prs' | 'known'>) => {
      const next: Run = { ...r, id: Date.now(), done: 0, state: 'waits', why: '' };
      const from = rows.selected;
      start(next, () => {
        setKept(null);
        if (selected.current === id && from) moves.select(from);
      });
      rows.setView('mine');
      moves.select(id);
    },
    goOn: () => {
      if (run?.state === 'stopped') start(run, () => setKept(run));
    },
    /** Forgets the steps that are left. What was made stays on GitHub. */
    leave: () => {
      if (run?.state === 'stopped' || run?.state === 'done') setKept(null);
    },
  };
}
