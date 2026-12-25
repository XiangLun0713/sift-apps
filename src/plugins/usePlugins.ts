import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Part, type Plugin, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { fileKey, type Pr } from '../model';
import { useSetting } from '../settings';
import { seenOf } from './seen';

export type Result = { parts: Part[] } | { problem: string };
/** What you are writing. `was` is the code in its file, or null when it has none yet. */
export type Writing = { name: string; code: string; was: string | null };
const KEPT = 60;

export type Plugins = ReturnType<typeof usePlugins>;
/** The plugins in your folder, which of them you turned on, and the one you are writing. */
export function usePlugins({ notices: { say } }: Sift) {
  const [{ yours: all, examples }, setAll] = useState<{ yours: Plugin[]; examples: Plugin[] }>({
    yours: [],
    examples: [],
  });
  const [on, setOn] = useSetting<string[]>('plugins', []);
  const [writing, setWriting] = useState<Writing | null>(null);
  const at = writing ?? { name: examples[0]?.name ?? '', code: examples[0]?.code ?? '', was: null };
  /** The PR you try it on, by its key. Null is the first one. */
  const [triedOn, tryOn] = useState<string | null>(null);
  /** The same code on the same version of a PR always says the same. */
  const kept = useRef(new Map<string, Promise<Result>>());

  const load = useCallback(() => api.plugins().then(setAll, say), [say]);
  useEffect(() => {
    void load();
    // You may have changed a file in another app meanwhile.
    const back = () => void load();
    addEventListener('focus', back);
    return () => removeEventListener('focus', back);
  }, [load]);

  const run = useCallback((code: string, pr: Pr): Promise<Result> => {
    const key = `${fileKey(pr.raw)}\n${pr.title}\n${pr.risk}\n${code}`;
    const known = kept.current.get(key);
    if (known) return known;
    const said = api.runPlugin(refOf(pr.raw), code, seenOf(pr)).then(
      (parts) => ({ parts }),
      (e) => {
        // A busy Mac can stop one that is fine, so it may try again.
        kept.current.delete(key);
        return { problem: String(e) };
      },
    );
    kept.current.set(key, said);
    if (kept.current.size > KEPT) kept.current.delete(kept.current.keys().next().value!);
    return said;
  }, []);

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
    say(was === null ? `${name} is now a section in the brief` : `${name} is saved`);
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
    shown: all.filter((p) => on.includes(p.name) && !p.problem),
    isOn: (name: string) => on.includes(name),
    flip,
    writing: at,
    setWriting,
    triedOn,
    tryOn,
    run,
    save,
    remove,
    openFolder: () => void api.openPlugins().catch(say),
  };
}
