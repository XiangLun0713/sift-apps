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
  /** Those from last time that GitHub no longer names, such as after you signed in as someone else. */
  gone: string[];
  more: boolean;
  problem: string;
  state: 'asking' | 'answered' | 'failed';
};
const NONE: Yours = { repos: [], fresh: [], gone: [], more: false, problem: '', state: 'asking' };
const NOTHING: string[] = [];
const noteOf = ({ repos, more, problem, state }: Yours) => {
  if (state === 'asking') return repos.length ? 'From last time. Asking GitHub for new ones.' : '';
  if (state === 'answered') return more ? 'GitHub has more than these. Type the name of any other.' : '';
  return repos.length
    ? `GitHub did not answer, so this is the list from last time. ${problem}.`
    : `GitHub did not name your repositories. ${problem}. You can still type a name.`;
};

/** What GitHub says you can reach, once you want to add one. What it said last time shows at once. Nothing in it is opened. */
function useYours(wanted: boolean) {
  const [yours, setYours] = useState(NONE);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    const set = (next: (old: Yours) => Yours) => here && setYours(next);
    api.knownRepos().then(
      // GitHub can be the first to answer, or to fail.
      (kept) =>
        kept && set((old) => (old.state === 'answered' || old.repos.length ? old : { ...old, repos: kept.repos })),
      () => {},
    );
    api.yourRepos().then(
      ({ repos, more }) =>
        set((old) => ({
          repos: old.repos.length ? old.repos : repos,
          fresh: old.repos.length ? without(repos, old.repos) : [],
          // With more than it names, one that is missing can still be yours.
          gone: more ? [] : without(old.repos, repos),
          more,
          problem: '',
          state: 'answered',
        })),
      (e) => set((old) => ({ ...old, problem: String(e), state: 'failed' })),
    );
    return () => {
      here = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- going to the box again after a failure is another try
  }, [wanted, tries]);
  const again = () => {
    if (yours.state !== 'failed') return;
    setYours({ ...yours, state: 'asking' });
    setTries(tries + 1);
  };
  return [yours, again] as const;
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
  const [yours, again] = useYours(ready && adds);
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  /** A name can be looked up while you tick others. */
  const latest = useRef(chosen);
  latest.current = chosen;
  // One that is counted is also there to untick, whatever GitHub says.
  const other = without(chosen, [...first, ...yours.repos, ...yours.fresh]);
  // What comes later stands below, for the same reason.
  const parts = [
    { name: 'Chosen', repos: once([...first, ...other]) },
    { name: first.length ? 'More you can add' : 'Yours on GitHub', repos: without(yours.repos, first) },
    { name: 'New on GitHub', repos: without(yours.fresh, first) },
  ].map((p) => ({ ...p, owners: byOwner(p.repos, text) }));
  // One that is gone is looked up like any other name you type.
  const all = without(
    parts.flatMap((p) => p.repos),
    yours.gone,
  );
  const waits = ready && adds && yours.state === 'asking';
  /** Behind a long list of chosen ones nobody would see that there are more, so the box goes to them. */
  const box = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLSpanElement>(null);
  const stage = !adds || !first.length ? '' : yours.repos.length ? 'listed' : 'asked';
  /** Where that left the box. Once you scroll or tick, it stays where you have it. */
  const left = useRef<number | null>(null);
  const used = useRef(false);
  useLayoutEffect(() => {
    const at = box.current;
    if (!stage || !at || !more.current || used.current) return;
    if (left.current !== null && left.current !== at.scrollTop) return;
    at.scrollTop += more.current.getBoundingClientRect().top - at.getBoundingClientRect().top;
    left.current = at.scrollTop;
  }, [stage]);
  const name = text.trim();
  const unknown = isRepo(name) && !known(all, name);
  const tick = (repo: string) => {
    if (!known(latest.current, repo)) onChange([...latest.current, repo]);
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
          onFocus={() => {
            setAdds(true);
            again();
          }}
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
                <p className="part">{part.name}</p>
                {part.owners.map(([owner, repos]) => (
                  <section key={owner} aria-label={owner}>
                    <p className="owner">{owner}</p>
                    {repos.map((r) => {
                      const on = known(chosen, r);
                      return (
                        <label key={r}>
                          <input
                            type="checkbox"
                            aria-label={r}
                            checked={!!on}
                            disabled={!on && !!known(yours.gone, r)}
                            onChange={() => {
                              used.current = true;
                              onChange(toggled(chosen, on ?? r));
                            }}
                          />
                          {r.slice(owner.length + 1)}
                          {known(yours.gone, r) && <span className="mid">No longer on GitHub for you</span>}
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
        {said || (adds ? noteOf(yours) : '')}
      </p>
    </div>
  );
}
