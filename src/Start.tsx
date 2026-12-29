import { useCallback, useEffect, useState } from 'react';
import { api, type StoredDrafts } from './api';
import { App } from './App';
import { useEsc } from './app/useKeys';
import { startCalm } from './calm/useCalm';
import { type Config, withOwner } from './config';
import { moveExamples } from './market/move';
import { startNews } from './news/useNews';
import { Setup } from './Setup';
import { begin } from './start/kept';
import { useChoices } from './useChoices';
import { loadDrafts } from './work';

const SNOOZES = 'sift.snoozes';
function bringOver(owner: string) {
  const was = localStorage.getItem(SNOOZES);
  if (was) localStorage.setItem(SNOOZES, withOwner(was, owner));
}

const HELP = {
  'its settings':
    'Correct the file, or delete it to start again: ~/Library/Application Support/dev.sift.desktop/config.json',
  'your drafts': 'Nothing is lost or changed. Quit Sift and open it again.',
};

/** Loads your choices and your drafts first. Without them nothing can be shown, or a draft could be written over. */
export function Start() {
  useEsc();
  const { config, chosen, loaded, choose } = useChoices();
  const [drafts, setDrafts] = useState<StoredDrafts>();
  const [error, setError] = useState<{ of: keyof typeof HELP; why: string }>();
  const enter = useCallback(
    async (c: Config) => {
      const [owner] = c.owners;
      if (owner || c.repos) {
        if (owner) bringOver(owner);
        await moveExamples();
        try {
          setDrafts(await loadDrafts(owner));
        } catch (e) {
          return setError({ of: 'your drafts', why: String(e) });
        }
      }
      loaded(c);
    },
    [loaded],
  );
  useEffect(() => {
    api.settings().then(enter, (e) => setError({ of: 'its settings', why: String(e) }));
  }, [enter]);
  const setUp = async (next: Config, look: boolean) => {
    await api.saveSettings(next);
    startNews();
    startCalm();
    begin(look);
    await enter(next);
  };
  if (error)
    return (
      <main className="setup">
        <div className="in">
          <h1>Sift could not read {error.of}</h1>
          <p className="mid">{error.why}</p>
          <p className="mid">{HELP[error.of]}</p>
        </div>
      </main>
    );
  if (!config || !chosen) return null;
  if (!drafts) return <Setup config={config} onDone={setUp} />;
  // The window has the newest drafts once they are loaded.
  return <App config={config} chosen={chosen} drafts={drafts} onConfig={choose} />;
}
