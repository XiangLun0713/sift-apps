import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { api, type Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { startOrder } from '../panels/parts';
import { lineUp, moveBeside, PLUGIN, SHIPPED } from '../panels/places';
import { type On, runs, stateOf, subscribe, turnOn } from './live';
import { useAhead } from './useAhead';
import { worksOn } from './where';

/** What you are writing. `was` is the code in its file, or null when it has none yet. */
export type Writing = { name: string; code: string; was: string | null };
/** A plugin on its page. The id of one of yours is its name. One that comes with Sift can have the same name. */
export type Listed = Plugin & { id: string; shipped: boolean };
/** One you removed, with what comes back when you undo that. */
type Gone = { plugin: Listed; wasOn: boolean; only: string[] | undefined };

const yours = (p: Plugin): Listed => ({ ...p, id: p.name, shipped: false });
const shipped = (p: Plugin): Listed => ({ ...p, id: SHIPPED + p.name, shipped: true });
/** To write in one that comes with Sift is to write a copy of it. */
function copyOf({ name, code }: Plugin, all: Plugin[]): Writing {
  const free = (n: number): string => {
    const copy = `${name} copy${n > 1 ? ` ${n}` : ''}`;
    return all.some((p) => p.name.toLowerCase() === copy.toLowerCase()) ? free(n + 1) : copy;
  };
  return { name: free(1), code, was: null };
}

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins that come with Sift and those in your folder, what is on, and the one you are writing. */
export function usePlugins(sift: Sift) {
  const { say } = sift.notices;
  const { parts } = sift.shell;
  const [files, setFiles] = useState<{ yours: Plugin[]; examples: Plugin[] }>({ yours: [], examples: [] });
  const [gone, setGone] = useState<Gone[]>([]);
  const [writing, setWriting] = useState<Writing | null>(null);
  /** The line on the page that you pressed last. */
  const [picked, setPicked] = useState<string | null>(null);
  const [first] = files.examples;
  const at = writing ?? (first ? copyOf(first, files.yours) : { name: '', code: '', was: null });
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

  const isOn = (p: Listed) => parts.on.includes(p.id) && !p.problem && !isGone(p.id);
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

  const save = async () => {
    const { was, code } = at;
    const name = at.name.trim();
    try {
      await api.savePlugin(name, code, was);
    } catch (e) {
      return say(e);
    }
    setWriting({ name, code, was: code });
    setPicked(name);
    // A new one is shown at once. One that you turned off stays off.
    if (was === null) parts.turnPlugin(name, true);
    await load();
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
    // The code stays in the box too.
    setWriting((w) => (w?.name === name ? { ...w, was: null } : w));
    await load();
    say(`${name} is removed. Undo is in its line until you leave the page.`);
  };
  const undo = async (name: string) => {
    const back = gone.find((g) => g.plugin.id === name);
    if (!back) return;
    const { code } = back.plugin;
    try {
      await api.savePlugin(name, code, null);
    } catch (e) {
      return say(e);
    }
    parts.turnPlugin(name, back.wasOn);
    parts.setOnly(name, back.only);
    setWriting((w) => (w?.name === name && w.was === null ? { ...w, was: code } : w));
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
    picked: picked ?? (first ? SHIPPED + first.name : null),
    pick: (p: Listed) => {
      setPicked(p.id);
      setWriting(p.shipped ? copyOf(p, files.yours) : { name: p.name, code: p.code, was: p.code });
    },
    writing: at,
    setWriting,
    triedOn,
    tryOn,
    save,
    remove,
    undo,
    /** You left the page, so what you removed is gone for good. */
    forget: useCallback(() => setGone([]), []),
    openFolder: () => void api.openPlugins().catch(say),
  };
}
