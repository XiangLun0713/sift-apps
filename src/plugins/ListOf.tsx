import { nameIn } from '../shell/lists';
import type { Plugins } from './usePlugins';

const ALL = '';
/** Whose list you look at: the one for all repositories, or that of a single one. */
export function ListOf({ plugins }: { plugins: Plugins }) {
  const { repos, repo, look, hasOwn, owners, follow } = plugins;
  if (!repos.length) return null;
  const isOwner = (name: string) => nameIn(Object.fromEntries(owners.map((o) => [o, true])), name) !== undefined;
  return (
    <div className="plist">
      <label className="pfor mid">
        In
        <select aria-label="Repository" value={repo ?? ALL} onChange={(e) => look(e.target.value || null)}>
          <option value={ALL}>All repositories</option>
          {repos.map((name) => (
            <option key={name} value={name}>
              {name}
              {isOwner(name) ? ', its own list' : ''}
            </option>
          ))}
        </select>
      </label>
      {repo && (
        <p className="mid">
          {hasOwn ? (
            <>
              This repository has a list of its own.{' '}
              <button type="button" className="lnk" onClick={follow}>
                Use the one for all again
              </button>
            </>
          ) : (
            'The same as in all repositories. Change something, and it gets a list of its own.'
          )}
        </p>
      )}
    </div>
  );
}
