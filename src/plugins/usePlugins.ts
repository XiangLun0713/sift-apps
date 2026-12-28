import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { api, type Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { isOwn } from '../market/store';
import { startOrder } from '../panels/parts';
import { lineUp, moveBeside, PLUGIN, SHIPPED } from '../panels/places';
import { pageOf } from '../shell/slots';
import type { Made } from '../typed/checker';
import { type On, runs, stateOf, subscribe, turnOn } from './live';
import { useAhead } from './useAhead';
import { useMarketed } from './useMarketed';
import { useWriting } from './useWriting';
import { worksOn } from './where';

/** A plugin on its page. The id of one of yours is its name. One that comes with Sift can have the same name. */
export type Listed = Plugin & { id: string; shipped: boolean };
/** One you removed, with what comes back when you undo that. */
type Gone = { plugin: Listed; wasOn: boolean; only: string[] | undefined };

const yours = (p: Plugin): Listed => ({ ...p, id: p.name, shipped: false });
const shipped = (p: Plugin): Listed => ({ ...p, id: SHIPPED + p.name, shipped: true });

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins that come with Sift and those in your folder, what is on, and the one you are writing. */
export function usePlugins(sift: Sift) {
  const { say } = sift.notices;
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

  /**
   * Whatever was known under this name was about another file. Called before a new one is there, or it could run
   * before you turned it on.
   */
  const fresh = (name: string) => {
    parts.turnPlugin(name, false);
    parts.setOnly(name, undefined);
    setGone((o) => o.filter((g) => g.plugin.id !== name));
  };
  useMarketed({ files, fresh, isNew: box.isNew, load, go: () => sift.moves.openPage(pageOf('plugins', 'plugins')) });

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
  /** Its place in the brief and in the layouts stays, as for one that is off. */
  const remove = async (name: string) => {
    let plugin: Plugin | undefined;
    try {
      // What is in the file now, because another app may have changed it since.
      plugin = (await api.plugins()).yours.find((p) => p.name === name);
      if (plugin?.problem) throw plugin.problem;
      if (plugin) await api.removePlugin(name);
    } catch (e) {
      return say(e);
    }
    if (plugin) {
      const now: Gone = { plugin: yours(plugin), wasOn: parts.on.includes(name), only: parts.only[name] };
      setGone((o) => [...o.filter((g) => g.plugin.id !== name), now]);
    }
    parts.turnPlugin(name, false);
    parts.setOnly(name, undefined);
    box.isRemoved(name);
    await load();
    say(`${name} is removed. Undo is in its line until you leave the page.`);
  };
  const undo = async (name: string) => {
    const back = gone.find((g) => g.plugin.id === name);
    if (!back) return;
    const { source, code, state } = back.plugin;
    try {
      await api.bringBackPlugin(name, source, code, state);
    } catch (e) {
      return say(e);
    }
    parts.turnPlugin(name, back.wasOn);
    parts.setOnly(name, back.only);
    box.isBack(name, source);
    await load();
    setGone((o) => o.filter((g) => g !== back));
    say(`${name} is back`);
  };
  const move = (id: string, near: string, after: boolean) =>
    parts.setOrder(moveBeside(order, PLUGIN + id, PLUGIN + near, after));
  return {
    /** All plugins in your order. */
    lines,
    isGone,
    shown,
    isOn,
    flip: parts.turnPlugin,
    worksIn: (id: string) => parts.only[id],
    setWorksIn: parts.setOnly,
    move,
    /** Past the one before or behind it. Says where it stands then. */
    step: (id: string, by: 1 | -1) => {
      const i = lines.findIndex((p) => p.id === id);
      const next = lines[i + by];
      if (!next) return;
      move(id, next.id, by > 0);
      say(`${lines[i]!.name} is now ${i + by + 1} of ${lines.length} plugins`);
    },
    /** The line whose code stands in the box. */
    picked: box.at.startsWith('mine ') ? box.at.slice(5) : SHIPPED + box.at.slice(4),
    pick: (p: Listed) => box.open(p.shipped ? `new ${p.name}` : `mine ${p.name}`),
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
