import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api';
import { toggled } from '../config';
import { Waits } from '../Waits';
import { byOwner, isRepo, known, once, without } from './repos';
import './allowed.css';

type Yours = {
  /** Those Sift remembers from last time, or the first answer. */
  repos: string[];
  /** Those that GitHub named after you saw the others. */
  fresh: string[];
  note: string;
  asking: boolean;
};
const NONE: Yours = { repos: [], fresh: [], note: '', asking: true };
const NOTHING: string[] = [];
const MORE = 'GitHub has more than these. Type the name of any other.';

/** What GitHub says you can reach, once you want to add one. What it said last time shows at once. Nothing in it is opened. */
function useYours(wanted: boolean) {
  const [yours, setYours] = useState(NONE);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    const set = (next: (old: Yours) => Yours) => here && setYours(next);
    api.knownRepos().then(
      // GitHub can be the first to answer.
      (kept) => kept && set((old) => (old.asking ? { ...old, repos: kept.repos } : old)),
      () => {},
    );
    api.yourRepos().then(
      ({ repos, more }) =>
        set((old) => ({
          repos: old.repos.length ? old.repos : repos,
          fresh: old.repos.length ? without(repos, old.repos) : [],
          note: more ? MORE : '',
          asking: false,
        })),
      (e) =>
        set((old) => ({
          ...old,
          note: old.repos.length
            ? `GitHub did not answer, so this is the list from last time. ${e}.`
            : `GitHub did not name your repositories. ${e}. You can still type a name.`,
          asking: false,
        })),
    );
    return () => {
      here = false;
    };
  }, [wanted]);
  return yours;
}

type Props = {
  ready?: boolean;
  chosen: string[];
  /** What is saved, so that one you have just taken off can still be ticked again. */
  saved?: string[];
  onChange(next: string[]): void;
};
/** The repositories you chose, and a box that adds more. GitHub is asked once you go to that box, or at once when there is nothing yet. */
export function RepoPicker({ ready = true, chosen, saved = NOTHING, onChange }: Props) {
  // The ones you had when this opened come first. They stay in place while you tick, so no row moves under the pointer.
  const [first, setFirst] = useState(() => once([...saved, ...chosen]));
  const [adds, setAdds] = useState(!first.length);
  const yours = useYours(ready && adds);
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  // What comes later stands below, for the same reason.
  const parts = [
    { name: 'Chosen', repos: first },
    { name: first.length ? 'More you can add' : 'Yours on GitHub', repos: without(yours.repos, first) },
    { name: 'New on GitHub', repos: without(yours.fresh, first) },
  ].map((p) => ({ ...p, owners: byOwner(p.repos, text) }));
  const all = parts.flatMap((p) => p.repos);
  const waits = ready && adds && yours.asking;
  /** Behind a long list of chosen ones nobody would see that there are more, so the box goes to them. */
  const box = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLSpanElement>(null);
  const stage = !adds || !first.length ? '' : yours.repos.length ? 'listed' : 'asked';
  useLayoutEffect(() => {
    if (stage && box.current && more.current)
      box.current.scrollTop += more.current.getBoundingClientRect().top - box.current.getBoundingClientRect().top;
  }, [stage]);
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
          placeholder="Add one: find it, or type owner/name"
          aria-label="Find or add a repository"
          onFocus={() => setAdds(true)}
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
      <div className="repolist owners scroll" ref={box}>
        {parts.map((part, i) => (
          <Fragment key={part.name}>
            {i === 1 && <span ref={more} />}
            {part.owners.length > 0 && (
              <section aria-label={part.name}>
                <h3>{part.name}</h3>
                {part.owners.map(([owner, repos]) => (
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
                ))}
              </section>
            )}
          </Fragment>
        ))}
        {!ready && <p className="mid">Sign in to GitHub to see yours</p>}
        {waits && !yours.repos.length && <Waits says="Asking GitHub for your repositories" rows={6} />}
        {ready && !waits && !parts.some((p) => p.owners.length) && (
          <p className="mid">
            {unknown ? `Add ${name} to look for it on GitHub.` : 'None of your repositories has that in its name.'}
          </p>
        )}
      </div>
      <p className={`reposaid ${said ? 'minus' : 'mid'}`} role={said ? 'alert' : undefined}>
        {said || (waits && yours.repos.length ? 'From last time. Asking GitHub for new ones.' : yours.note)}
      </p>
    </div>
  );
}
