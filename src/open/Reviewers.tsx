import { useEffect, useState } from 'react';
import { api, type Branch, type Reviewer } from '../api';

const called = (r: Reviewer) => `${r.team ? 'team ' : ''}${r.name}`;
const same = (a: Reviewer, b: Reviewer) => a.name === b.name && a.team === b.team;

type Props = {
  at: Omit<Branch, 'branch'>;
  asked: Reviewer[];
  suggested: Reviewer[];
  /** Only people can be asked, no teams. */
  people?: boolean;
  onChange(asked: Reviewer[]): void;
};
/** Who is asked to review it: someone you asked before, or anyone you look up. */
export function Reviewers({ at: { owner, repo }, asked, suggested, people = false, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Reviewer[] | string>();
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return setFound(undefined);
    let live = true;
    const put = (f: Reviewer[] | string) => {
      if (live) setFound(f);
    };
    const t = setTimeout(
      () =>
        api.editFind({ owner, repo, number: 0 }, text).then(
          (f) => put(f.people.filter((r) => !people || !r.team)),
          (e) => put(String(e)),
        ),
      250,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, owner, repo, people]);
  const add = (r: Reviewer) => {
    onChange([...asked.filter((x) => !same(x, r)), r]);
    setQuery('');
  };
  const typed = !!query.trim();
  const offers = typed ? (Array.isArray(found) ? found : []) : suggested;
  return (
    <>
      <div className="chips">
        <span className="dim">Reviewers</span>
        {asked.map((r) => (
          <button
            type="button"
            key={called(r)}
            title="Remove"
            onClick={() => onChange(asked.filter((x) => !same(x, r)))}
          >
            {called(r)} ×
          </button>
        ))}
        {!asked.length && <span className="mid">Nobody yet</span>}
      </div>
      <label>
        Ask
        <input
          value={query}
          placeholder={people ? 'A person' : 'A person or team'}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.metaKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (offers[0]) add(offers[0]);
          }}
        />
      </label>
      <div className="chips finds offers">
        {offers
          .filter((r) => !asked.some((x) => same(x, r)))
          .map((r) => (
            <button type="button" key={called(r)} className="add" onClick={() => add(r)}>
              + {called(r)}
              {r.note && r.note !== r.name && <span className="dim"> {r.note}</span>}
            </button>
          ))}
        {typed && typeof found === 'string' && <span className="minus">{found}</span>}
        {typed && Array.isArray(found) && !found.length && <span className="mid">Nobody found</span>}
      </div>
    </>
  );
}
