import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { api, type Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { takeProblem } from '../market/move';
import { isOwn, type Taken } from '../market/store';
import { startOrder } from '../panels/parts';
import { lineUp, moveBeside, PLUGIN, SHIPPED } from '../panels/places';
import { readAgain } from '../settings';
import { pageOf } from '../shell/slots';
import { holdPlugin } from '../spaces/kept';
import type { Made } from '../typed/checker';
import { type On, runs, stateOf, subscribe, turnOn } from './live';
import { useAhead } from './useAhead';
import { useMarketed } from './useMarketed';
import { NEW, useWriting, type Which } from './useWriting';
import { worksOn } from './where';

/** A plugin on its page. The id of one of yours is its name. One that comes with Sift can have the same name. */
export type Listed = Plugin & { id: string; shipped: boolean };
/** One you removed, with what comes back when you undo that. */
type Gone = { plugin: Listed; undo: Taken['undo'] };

const yours = (p: Plugin): Listed => ({ ...p, id: p.name, shipped: false });
const shipped = (p: Plugin): Listed => ({ ...p, id: SHIPPED + p.name, shipped: true });

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins that come with Sift and those in your folder, what is on, and the one you are writing. */
export function usePlugins(sift: Sift) {
  const { say, setProblem } = sift.notices;
  const { parts } = sift.shell;
  const [files, setFiles] = useState<{ yours: Plugin[]; examples: Plugin[] }>({ yours: [], examples: [] });
  const [gone, setGone] = useState<Gone[]>([]);
  const box = useWriting(files.yours, files.examples);
  const { forget: forgetDrafts } = box;
  /** The PR you try it on, by its key. Null is the first one. */
  const [triedOn, tryOn] = useState<string | null>(null);
  const load = useCallback(() => api.plugins().then(setFiles, say), [say]);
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
    parts.turnPlugin(name, false);
    parts.setOnly(name, undefined);
    setGone((o) => o.filter((g) => g.plugin.id !== name));
  };
  /** Removes one, for this page and for the marketplace. Its place in the brief and in the layouts stays. */
  const take = async (name: string): Promise<Taken & { plugin: Listed }> => {
    // What is in the file now, because another app may have changed it since.
    const plugin = (await api.plugins()).yours.find((p) => p.name === name);
    if (plugin?.problem) throw new Error(plugin.problem);
    const again = holdPlugin(name);
    if (plugin) await api.removePlugin(name);
    parts.turnPlugin(name, false);
    parts.setOnly(name, undefined);
    box.isRemoved(name);
    await load();
    if (!plugin) throw new Error(`${name} is already gone`);
    const { source, code, state } = plugin;
    const undo = async () => {
      await api.bringBackPlugin(name, source, code, state);
      again();
      readAgain(['plugins', 'only']);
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
  const mine = files.yours.map(yours);
  for (const { plugin } of gone) {
    if (mine.some((p) => p.id === plugin.id)) continue;
    const next = mine.findIndex((p) => p.name.toLowerCase() > plugin.name.toLowerCase());
    mine.splice(next < 0 ? mine.length : next, 0, plugin);
  }
  const all = [...mine, ...files.examples.map(shipped)];
  const order = lineUp(startOrder(all.map((p) => PLUGIN + p.id)), parts.order);
  const lines = order.flatMap((id) => all.filter((p) => PLUGIN + p.id === id));
  const isGone = (id: string) => gone.some((g) => g.plugin.id === id) && !files.yours.some((p) => p.name === id);

  const isOn = (p: Listed) => parts.on.includes(p.id) && !!p.code && !isGone(p.id);
  const toOn = ({ id, name, code, fills }: Listed): On => ({ id, name, code, fills, only: parts.only[id] });
  // In the order of someone who never moved one, because the brief puts them in yours.
  const shown = all.filter(isOn).map(toOn);
  const live = JSON.stringify(lines.filter(isOn).map(toOn));
  // Before the page is drawn, so that one you turned off is gone everywhere at once.
  useLayoutEffect(() => turnOn(JSON.parse(live) as On[]), [live]);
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
      parts.turnPlugin(name, true);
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
  const picked = !box.at ? null : box.at.startsWith('mine ') ? box.at.slice(5) : SHIPPED + box.at.slice(NEW.length);
  const installed = lines.filter((p) => !p.shipped);
  return {
    /** Yours, in your order. */
    installed,
    /** Those that come with Sift. */
    shipped: lines.filter((p) => p.shipped),
    isGone,
    shown,
    isOn,
    flip: parts.turnPlugin,
    worksIn: (id: string) => parts.only[id],
    setWorksIn: parts.setOnly,
    /** Past the one before or behind it, here and in the brief. Says where it stands then. */
    step: (id: string, by: 1 | -1) => {
      const i = installed.findIndex((p) => p.id === id);
      const next = installed[i + by];
      if (!next) return;
      parts.setOrder(moveBeside(order, PLUGIN + id, PLUGIN + next.id, by > 0));
      say(`${installed[i]!.name} is now ${i + by + 1} of ${installed.length} plugins`);
    },
    picked,
    /** Opens what is behind its line, or shuts it. */
    pick: (p: Listed) => box.open(picked === p.id ? null : p.shipped ? `${NEW}${p.name}` : `mine ${p.name}`),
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
