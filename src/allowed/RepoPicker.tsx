import { useEffect, useState } from 'react';
import { api } from '../api';
import { toggled } from '../config';
import { byOwner, isRepo, known, once } from './repos';
import './allowed.css';

type Yours = { repos: string[]; note: string };
/** What GitHub says you can reach. Nothing in it is opened. */
function useYours(ready: boolean) {
  const [yours, setYours] = useState<Yours>();
  useEffect(() => {
    if (!ready) return;
    let here = true;
    const set = (next: Yours) => here && setYours(next);
    api.yourRepos().then(
      ({ repos, more }) => set({ repos, note: more ? 'GitHub has more than these. Type the name of any other.' : '' }),
      (e) => set({ repos: [], note: `GitHub did not name your repositories. ${e}. You can still type a name.` }),
    );
    return () => {
      here = false;
    };
  }, [ready]);
  return yours;
}

type Props = { ready?: boolean; chosen: string[]; onChange(next: string[]): void };
/** Every repository you can reach, by owner, and a box that finds one or adds one by name. */
export function RepoPicker({ ready = true, chosen, onChange }: Props) {
  const yours = useYours(ready);
  // The ones you had when this opened come first. They stay in place while you tick, so no row moves under the pointer.
  const [first, setFirst] = useState(chosen);
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const all = once([...first, ...(yours?.repos ?? [])]);
  const groups = byOwner(all, text);
  const name = text.trim();
  const unknown = isRepo(name) && !known(all, name);
  const tick = (repo: string) => {
    if (!known(chosen, repo)) onChange([...chosen, repo]);
  };
  const add = () => {
    const there = known(all, name);
    if (there) {
      tick(there);
      return setText('');
    }
    if (!name) return;
    if (!isRepo(name)) return setSaid('Write it as owner/name to add one that is not in the list.');
    setBusy(true);
    api
      .lookUpRepo(name)
      .then((found) => {
        setFirst((o) => once([...o, found]));
        tick(found);
        setText('');
      })
      .catch((e) => setSaid(String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="repos">
      <div className="repofind">
        <input
          type="text"
          className="field"
          value={text}
          placeholder="Find one, or type owner/name"
          aria-label="Find or add a repository"
          onChange={(e) => {
            setText(e.target.value);
            setSaid('');
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (!busy) add();
          }}
        />
        <button type="button" className="btn" disabled={!unknown || busy} onClick={add}>
          {busy ? 'Looking' : 'Add'}
        </button>
      </div>
      <div className="repolist owners scroll">
        {!yours ? (
          <p className="mid">{ready ? 'Asking GitHub for your repositories' : 'Sign in to GitHub to see yours'}</p>
        ) : groups.length ? (
          groups.map(([owner, repos]) => (
            <section key={owner} aria-label={owner}>
              <h4>{owner}</h4>
              {repos.map((r) => {
                const on = known(chosen, r);
                return (
                  <label key={r}>
                    <input
                      type="checkbox"
                      aria-label={r}
                      checked={!!on}
                      onChange={() => onChange(toggled(chosen, on ?? r))}
                    />
                    {r.slice(owner.length + 1)}
                  </label>
                );
              })}
            </section>
          ))
        ) : (
          <p className="mid">
            {unknown ? `Add ${name} to look for it on GitHub.` : 'None of your repositories has that in its name.'}
          </p>
        )}
      </div>
      <p className={`reposaid ${said ? 'minus' : 'mid'}`} role={said ? 'alert' : undefined}>
        {said || yours?.note}
      </p>
    </div>
  );
}
