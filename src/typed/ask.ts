import type { Checker } from './checker';
import type { Answer, Question } from './worker';

type Say<K extends keyof Checker> = ReturnType<Checker[K]>;
/** Asks the type checker. An answer that a newer question of the same kind has overtaken is null. */
export type Ask = <K extends keyof Checker>(ask: K, ...args: Parameters<Checker[K]>) => Promise<Say<K> | null>;
export type Running = { ask: Ask; stop(): void };

type Waiting = { question: Omit<Question, 'id'>; done(said: unknown): void; fail(why: Error): void };
type Line = Pick<Worker, 'postMessage' | 'terminate' | 'addEventListener'>;

/**
 * Starts the type checker, which takes up to a second. Of each kind of question one is on its way and one can wait, so
 * someone who types fast never waits for answers that nobody needs any more. `stop` gives its memory back.
 */
export function startChecker(worker: Line = new Worker('/typed.js', { type: 'module' })): Running {
  const running = new Map<keyof Checker, Waiting & { id: number }>();
  const next = new Map<keyof Checker, Waiting>();
  let last = 0;
  let broken: Error | null = null;
  let leaving = false;
  /** A plugin you saved right before you left is still made. */
  const end = () => {
    if (!running.has('make')) worker.terminate();
  };
  const send = (w: Waiting) => {
    last += 1;
    running.set(w.question.ask, { ...w, id: last });
    worker.postMessage({ ...w.question, id: last } satisfies Question);
  };
  worker.addEventListener('message', (e) => {
    const said = (e as MessageEvent<Answer>).data;
    const [kind, asked] = [...running].find(([, w]) => w.id === said.id) ?? [];
    if (!kind || !asked) return;
    running.delete(kind);
    const newer = next.get(kind);
    next.delete(kind);
    if ('wrong' in said) asked.fail(new Error(said.wrong));
    else asked.done(newer ? null : said.said);
    if (leaving) end();
    else if (newer) send(newer);
  });
  worker.addEventListener('error', () => {
    broken = new Error('The type checker stopped. Go to another page and come back to start it again.');
    for (const w of [...running.values(), ...next.values()]) w.fail(broken);
    running.clear();
    next.clear();
  });
  return {
    ask: (ask, ...args) =>
      new Promise((done, fail) => {
        if (broken) return fail(broken);
        const w: Waiting = { question: { ask, args }, done: done as Waiting['done'], fail };
        if (!running.has(ask)) return send(w);
        next.get(ask)?.done(null);
        next.set(ask, w);
      }),
    stop: () => {
      leaving = true;
      end();
    },
  };
}
