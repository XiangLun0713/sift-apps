import { useCallback, useRef, useState } from 'react';
import { api } from './api';
import type { Config } from './config';

/**
 * Your settings, twice. `config` is what is saved, and what Sift goes by. `chosen` is what you chose, a moment earlier.
 * A change must start from `chosen`: the whole file is written each time, so one that starts from `config` would undo
 * a choice that is still being saved.
 */
export function useChoices() {
  const [config, setConfig] = useState<Config>();
  const [chosen, setChosen] = useState<Config>();
  const saved = useRef<Config>(undefined);
  const newest = useRef<Config>(undefined);
  const last = useRef<Promise<void>>(Promise.resolve());

  const loaded = useCallback((c: Config) => {
    saved.current = c;
    newest.current = c;
    setConfig(c);
    setChosen(c);
  }, []);
  const choose = useCallback(async (next: Config) => {
    newest.current = next;
    setChosen(next);
    // One after another, or an older choice could be written last.
    const mine = last.current
      .catch(() => {})
      .then(async () => {
        await api.saveSettings(next);
        saved.current = next;
        setConfig(next);
      });
    last.current = mine;
    try {
      await mine;
    } catch (e) {
      // A newer choice holds this one too, so what comes of that counts for both.
      if (newest.current !== next) return last.current;
      newest.current = saved.current;
      setChosen(saved.current);
      throw e;
    }
  }, []);
  return { config, chosen, loaded, choose };
}
