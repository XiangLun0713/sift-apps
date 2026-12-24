import { useEffect, useState } from 'react';
import { App } from './App';
import { api } from './api';
import { type Config, withOwner } from './config';
import { Setup } from './Setup';

const OLD = ['sift.drafts', 'sift.snoozes'];
function bringOver(owner: string) {
  for (const key of OLD) {
    const was = localStorage.getItem(key);
    if (was) localStorage.setItem(key, withOwner(was, owner));
  }
}

/** Loads your choices first, because nothing can be shown without them. */
export function Start() {
  const [config, setConfig] = useState<Config>();
  const [error, setError] = useState('');
  useEffect(() => {
    api.settings().then(
      (c) => {
        if (c.owners[0]) bringOver(c.owners[0]);
        setConfig(c);
      },
      (e) => setError(String(e)),
    );
  }, []);
  const save = async (next: Config) => {
    await api.saveSettings(next);
    setConfig(next);
  };
  if (error)
    return (
      <main className="setup">
        <div className="in">
          <h1>Sift could not read its settings</h1>
          <p className="mid">{error}</p>
          <p className="mid">
            Correct the file, or delete it to start again: ~/Library/Application Support/dev.sift.desktop/config.json
          </p>
        </div>
      </main>
    );
  if (!config) return null;
  return config.owners.length ? <App config={config} onConfig={save} /> : <Setup config={config} onDone={save} />;
}
