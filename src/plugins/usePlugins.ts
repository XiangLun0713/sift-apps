import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { api, type Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { useSetting } from '../settings';
import { runs, stateOf, subscribe, turnOn } from './live';
import { useAhead } from './useAhead';

/** What you are writing. `was` is the code in its file, or null when it has none yet. */
export type Writing = { name: string; code: string; was: string | null };

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins in your folder, which of them you turned on, and the one you are writing. */
export function usePlugins(sift: Sift) {
  const { say } = sift.notices;
  const [{ yours: all, examples }, setAll] = useState<{ yours: Plugin[]; examples: Plugin[] }>({
    yours: [],
    examples: [],
  });
  const [on, setOn] = useSetting<string[]>('plugins', []);
  const [writing, setWriting] = useState<Writing | null>(null);
  const at = writing ?? { name: examples[0]?.name ?? '', code: examples[0]?.code ?? '', was: null };
  /** The PR you try it on, by its key. Null is the first one. */
  const [triedOn, tryOn] = useState<string | null>(null);
  const load = useCallback(() => api.plugins().then(setAll, say), [say]);
  useEffect(() => {
    void load();
    // You may have changed a file in another app meanwhile.
    const back = () => void load();
    addEventListener('focus', back);
    return () => removeEventListener('focus', back);
  }, [load]);

  const shown = all.filter((p) => on.includes(p.name) && !p.problem);
  const live = JSON.stringify(shown);
  // Before the page is drawn, so that one you turned off is gone everywhere at once.
  useLayoutEffect(() => turnOn(JSON.parse(live) as Plugin[]), [live]);
  const { pr } = sift.rows;
  // The brief is drawn again only when a plugin on this PR has news for its own panel.
  useSyncExternalStore(subscribe, () =>
    pr ? shown.map((p) => p.fills.includes('panel') && stateOf(p.code, pr)).join() : '',
  );
  useAhead(sift, shown, runs);

  const flip = (name: string, to: boolean) => setOn((o) => [...o.filter((x) => x !== name), ...(to ? [name] : [])]);
  const save = async () => {
    const { was, code } = at;
    const name = at.name.trim();
    try {
      await api.savePlugin(name, code, was);
    } catch (e) {
      return say(e);
    }
    setWriting({ name, code, was: code });
    // A new one is shown at once. One that you turned off stays off.
    if (was === null) flip(name, true);
    await load();
    say(was === null ? `${name} is on` : `${name} is saved`);
  };
  const remove = async (name: string) => {
    try {
      await api.removePlugin(name);
    } catch (e) {
      return say(e);
    }
    flip(name, false);
    // The code stays in the box, so removing the wrong one costs nothing.
    setWriting((w) => (w?.name === name ? { ...w, was: null } : w));
    await load();
    say(`${name} is removed. Its code is still here, so you can save it again.`);
  };
  return {
    all,
    examples,
    shown,
    isOn: (name: string) => on.includes(name),
    flip,
    writing: at,
    setWriting,
    triedOn,
    tryOn,
    save,
    remove,
    openFolder: () => void api.openPlugins().catch(say),
  };
}
