import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { inUse, known, once } from '../allowed/repos';
import { api, type Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { takeProblem } from '../market/move';
import { isOwn, type Taken } from '../market/store';
import type { Pr } from '../model';
import type { Stand } from '../panels/memory';
import { startOrder } from '../panels/parts';
import { lineUp, moveAmong, PLUGIN } from '../panels/places';
import { readAgain } from '../settings';
import { repoIn } from '../shell/lists';
import { pageOf } from '../shell/slots';
import { holdPlugin } from '../spaces/kept';
import type { Made } from '../typed/checker';
import { type On, runs, stateOf, subscribe, turnOn } from './live';
import { useAhead } from './useAhead';
import { useMarketed } from './useMarketed';
import { NEW, useWriting, type Which } from './useWriting';
import { worksOn } from './where';

/** A plugin on its page. Its id is its name. */
export type Listed = Plugin & { id: string };
/** One you removed, with what comes back when you undo that. */
type Gone = { plugin: Listed; undo: Taken['undo'] };

const yours = (p: Plugin): Listed => ({ ...p, id: p.name });
/** The repositories you can give a list of their own: those Sift may touch, and those that have one. */
const reposOf = ({ config, queue, shell }: Sift) =>
  once([...(config.repos ?? (queue.queue ? inUse(queue.queue) : [])), ...Object.keys(shell.parts.lists)]).toSorted();

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins in your folder, what is on where, and the one you are writing. */
export function usePlugins(sift: Sift) {
  const { say, suggest, setProblem } = sift.notices;
  const { parts } = sift.shell;
  const [files, setFiles] = useState<Plugin[]>([]);
  const [gone, setGone] = useState<Gone[]>([]);
  const box = useWriting(files);
  const { forget: forgetDrafts } = box;
  /** The PR you try it on, by its key. Null is the first one. */
  const [triedOn, tryOn] = useState<string | null>(null);
  /** The repository whose list you look at. Null is the list for all of them. */
  const [looked, look] = useState<string | null>(null);
  const repos = reposOf(sift);
  const repo = looked && (known(repos, looked) ?? null);
  const list = parts.at(repo);
  const load = useCallback(() => api.plugins().then((all) => setFiles(all.yours), say), [say]);
  useEffect(() => {
    void load();
    // You may have changed a file in another app meanwhile.
    const back = () => void load();
    addEventListener('focus', back);
    return () => removeEventListener('focus', back);
  }, [load]);

  useEffect(() => {
    const problem = takeProblem();
    if (problem) setProblem(problem);
  }, [setProblem]);

  /**
   * Whatever was known under this name was about another file. Called before a new one is there, or it could run
   * before you turned it on.
   */
  const fresh = (name: string) => {
    parts.forgetPlugin(name);
    setGone((o) => o.filter((g) => g.plugin.id !== name));
  };
  /** Removes one, for this page and for the marketplace. Its place in the brief and in the layouts stays. */
  const take = async (name: string): Promise<Taken & { plugin: Listed }> => {
    // What is in the file now, because another app may have changed it since.
    const plugin = (await api.plugins()).yours.find((p) => p.name === name);
    if (plugin?.problem) throw new Error(plugin.problem);
    const again = holdPlugin(name);
    if (plugin) await api.removePlugin(name);
    parts.forgetPlugin(name);
    box.isRemoved(name);
    await load();
    if (!plugin) throw new Error(`${name} is already gone`);
    const { source, code, state } = plugin;
    const undo = async () => {
      await api.bringBackPlugin(name, source, code, state);
      again();
      readAgain(['plugins', 'only', 'repo-plugins']);
      box.isBack(name, source);
      await load();
      setGone((o) => o.filter((g) => g.plugin.id !== name));
      return { id: name, name, text: source };
    };
    return { plugin: yours(plugin), undo };
  };
  const go = () => sift.moves.openPage(pageOf('plugins', 'plugins'));
  useMarketed({ files, fresh, isNew: box.isNew, load, take, go });

  // One that you removed keeps its line, so what you see does not move and its place is known.
  const all = files.map(yours);
  for (const { plugin } of gone) {
    if (all.some((p) => p.id === plugin.id)) continue;
    const next = all.findIndex((p) => p.name.toLowerCase() > plugin.name.toLowerCase());
    all.splice(next < 0 ? all.length : next, 0, plugin);
  }
  const orderIn = (name: string | null) => lineUp(startOrder(all.map((p) => PLUGIN + p.id)), parts.at(name).order);
  const linesIn = (name: string | null) => orderIn(name).flatMap((id) => all.filter((p) => PLUGIN + p.id === id));
  const isGone = (id: string) => gone.some((g) => g.plugin.id === id) && !files.some((p) => p.name === id);

  const canRun = (p: Listed) => !!p.code && !isGone(p.id);
  const toOn = ({ id, name, code, fills }: Listed): On[] => {
    const works = parts.works(id);
    const isAny = works.usual || Object.values(works.repos ?? {}).includes(true);
    return isAny ? [{ id, name, code, fills, ...works }] : [];
  };
  // In the order of someone who never moved one, because the brief puts them in yours.
  const shown = all.filter(canRun).flatMap(toOn);
  const live = JSON.stringify([
    linesIn(null).filter(canRun).flatMap(toOn),
    Object.fromEntries(Object.keys(parts.lists).map((name) => [name, linesIn(name).map((p) => p.id)])),
  ]);
  // Before the page is drawn, so that one you turned off is gone everywhere at once.
  useLayoutEffect(() => turnOn(...(JSON.parse(live) as [On[], Record<string, string[]>])), [live]);
  const { pr } = sift.rows;
  // The brief is drawn again only when a plugin on this PR has news for its own panel.
  useSyncExternalStore(subscribe, () =>
    pr ? shown.map((p) => p.fills.includes('panel') && worksOn(p, pr) && stateOf(p.code, pr)).join() : '',
  );
  useAhead(sift, shown, runs);

  /** Only what the type checker found no fault in goes over the good one. `asked` is what it was asked about. */
  const save = async ({ source, code, faults }: Made, asked: string) => {
    const { was } = box.writing;
    const name = box.writing.name.trim();
    if (faults.length || code === null) {
      const n = faults.length === 1 ? 'There is 1 error' : `There are ${faults.length} errors`;
      return say(`Not saved. ${n} in it.${box.saved?.code ? ' The older one still runs.' : ''}`);
    }
    try {
      await api.savePlugin(name, source, code, was);
    } catch (e) {
      return say(e);
    }
    // A new one is shown at once. One that you turned off stays off.
    if (was === null) {
      list.turn(name, true);
      isOwn('plugins', name);
    }
    await load();
    box.isSaved(name, source, asked);
    setGone((o) => o.filter((g) => g.plugin.id !== name));
    say(was === null ? `${name} is on` : `${name} is saved`);
  };
  const remove = async (name: string) => {
    try {
      const { plugin, undo } = await take(name);
      setGone((o) => [...o.filter((g) => g.plugin.id !== name), { plugin, undo }]);
      say(`${name} is removed. Undo is in its line until you leave the page.`);
    } catch (e) {
      say(e instanceof Error ? e.message : e);
    }
  };
  const undo = async (name: string) => {
    try {
      await gone.find((g) => g.plugin.id === name)?.undo();
      say(`${name} is back`);
    } catch (e) {
      say(e);
    }
  };
  /** The line whose code stands in the box. */
  const picked = box.at?.startsWith('mine ') ? box.at.slice(5) : null;
  /** Those in the list you look at, in its order. */
  const installed = linesIn(repo);
  const isOn = (p: Listed) => canRun(p) && list.isOn(p.id);
  return {
    installed,
    isGone,
    shown,
    isOn,
    flip: list.turn,
    repos,
    repo,
    look,
    /** Whether the repository you look at has a list of its own. */
    hasOwn: list.own,
    /** The repositories that have one. */
    owners: Object.keys(parts.lists),
    /** Has the repository follow the list for all of them again. */
    follow: () => {
      const { list: was } = list;
      if (!was || !repo) return;
      list.put(null);
      suggest(`${repo} has the same plugins as all repositories again`, { name: 'Undo', run: () => list.put(was) });
    },
    /** Whether it works on this PR, as far as the list you look at says. */
    worksHere: (id: string, on: Pr) => (repo === null || repoIn({ pr: on }) === repo) && worksOn(parts.works(id), on),
    worksIn: (id: string) => parts.only[id],
    setWorksIn: parts.setOnly,
    /** Puts it at this place among the plugins, here and in the brief, and says so. */
    moveTo: (id: string, to: number) => {
      const from = installed.findIndex((p) => p.id === id);
      const at = Math.max(0, Math.min(installed.length - 1, to));
      if (from < 0 || at === from) return;
      const ids = installed.map((p) => PLUGIN + p.id);
      list.setOrder(moveAmong(orderIn(repo), ids, PLUGIN + id, at));
      say(`${installed[from]!.name} is now ${at + 1} of ${installed.length} plugins`);
    },
    /** Where its own panel stands, and what puts it elsewhere. */
    stands: (id: string) => sift.layout.standsIn(PLUGIN + id, repo),
    stand: (id: string, to: Stand) => sift.layout.stand(PLUGIN + id, to, repo, Object.keys(parts.lists)),
    picked,
    /** Opens what is behind its line, or shuts it. */
    pick: (p: Listed) => box.open(picked === p.id ? null : `mine ${p.name}`),
    /** Opens the code of a new one, or of one you began before. */
    write: (which: Which = NEW) => {
      box.open(which);
      // In a narrow window the code stands behind a tab.
      sift.layout.turn('code');
    },
    box,
    say,
    triedOn,
    tryOn,
    save,
    remove,
    undo,
    /** You left the page, so what you removed is gone for good. */
    forget: useCallback(() => {
      setGone([]);
      forgetDrafts();
    }, [forgetDrafts]),
    openFolder: () => void api.openPlugins().catch(say),
  };
}
