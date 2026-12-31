import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Adds, Plugin, PluginPlace, Said } from '../api';
import type { Pr } from '../model';
import { nameIn, repoIn, type Works } from '../shell/lists';
import type { SectionState } from '../shell/slots';
import { makeRuns } from './runs';
import { worksOn } from './where';

/**
 * The plugins that are on, and what they have said. Rows, lines and panels each listen for themselves, so an answer
 * draws only what it changes. Nothing that sorts, rates or approves may read this, and only the search that you type may
 * filter by it: `only-add.test.ts` looks.
 */
const heard = new Set<() => void>();
const tell = () => {
  for (const f of heard) f();
};
export const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export const runs = makeRuns(tell);

/** One that is on somewhere, and where. */
export type On = Pick<Plugin, 'name' | 'code' | 'fills'> & Works & { id: string };
let on: On[] = [];
/** The ids in the order of each repository that has one of its own. */
let orders: Record<string, string[]> = {};
/** From here on only these are drawn anywhere, in this order. */
export function turnOn(all: On[], own: Record<string, string[]> = {}) {
  on = all;
  orders = own;
  runs.keepAll(all.map((p) => p.code));
  tell();
}

/** What React is given has to be the same object for as long as it says the same. */
function useSaying<T>(what: () => T): T {
  const said = useSyncExternalStore(subscribe, () => JSON.stringify(what()));
  return useMemo(() => JSON.parse(said) as T, [said]);
}

function fillers(place: PluginPlace, pr: Pr) {
  const here = on.filter((p) => p.fills.includes(place) && worksOn(p, pr));
  const order = orders[nameIn(orders, repoIn({ pr })) ?? ''];
  return order ? here.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : here;
}
/** The plugins that add something to this place of a PR. Known before any of them has spoken, so their room can be kept. */
export const useFillers = (place: PluginPlace, pr: Pr) =>
  useSaying(() => fillers(place, pr).map(({ id, name, code }) => ({ id, name, code })));

/** Words of a plugin, always together with its name. */
export type Word = { by: string; text: string };
const addsOf = (code: string, pr: Pr): Adds | null => {
  const said = runs.saidOn(code, pr);
  return said && 'adds' in said ? said.adds : null;
};
export const useWords = (pr: Pr): Word[] =>
  useSaying(() =>
    fillers('list', pr).flatMap((p) => (addsOf(p.code, pr)?.list ?? []).map((text) => ({ by: p.name, text }))),
  );

/** By the number of the line in the new file. */
export type LineMarks = Map<number, Word[]>;
/** What plugins say about the lines of this PR, by file. */
export function useMarks(pr: Pr): Map<string, LineMarks> {
  const plugins = useFillers('code', pr);
  useEffect(() => {
    if (pr.files) for (const p of plugins) void runs.run(p.code, pr, true);
  }, [plugins, pr]);
  const all = useSaying(() =>
    fillers('code', pr).flatMap((p) => (addsOf(p.code, pr)?.code ?? []).map((m) => ({ ...m, by: p.name }))),
  );
  return useMemo(() => {
    const files = new Map<string, LineMarks>();
    for (const { path, line, by, text } of all) {
      const lines = files.get(path) ?? new Map<number, Word[]>();
      files.set(path, lines.set(line, [...(lines.get(line) ?? []), { by, text }]));
    }
    return files;
  }, [all]);
}

/** What one plugin says about this PR, which is asked now. The last answer stays until the next one is there. */
export function useSaid(code: string, pr: Pr, keep: boolean): Said | null {
  useEffect(() => {
    if (pr.files) void runs.run(code, pr, keep);
  }, [code, pr, keep]);
  const now = useSyncExternalStore(subscribe, () => runs.saidOn(code, pr));
  const last = useRef<Said | null>(null);
  if (now) last.current = now;
  return last.current;
}

/** The words that plugins put on the row of this PR, as they are now. */
export const wordsOn = (pr: Pr): string[] => fillers('list', pr).flatMap((p) => addsOf(p.code, pr)?.list ?? []);

/** What went wrong with a plugin on these PRs: the first of it, and on how many more PRs something did. */
export const useWrong = (code: string, prs: Pr[]) =>
  useSaying(() => {
    // Said once, in place of what went wrong on each PR.
    const what = runs.gaveUpOn(code);
    if (what) return { first: { key: null, what }, more: 0 };
    const all = prs.flatMap((pr) => {
      const said = runs.saidOn(code, pr);
      const what = said && ('problem' in said ? said.problem : said.adds.problems[0]);
      return what ? [{ key: pr.key, what }] : [];
    });
    return { first: all[0] ?? null, more: all.length - 1 };
  });

/** How its own panel stands on this PR. A plugin that was never asked is one that nobody knows about. */
export function stateOf(code: string, pr: Pr): SectionState | undefined {
  if (runs.isRunning(code, pr)) return 'loading';
  const said = runs.saidOn(code, pr);
  if (!said) return undefined;
  if ('problem' in said) return 'failed';
  return said.adds.panel.length ? undefined : 'empty';
}
