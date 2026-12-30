import { type KeyboardEvent, useEffect } from 'react';
import type { Use } from '../api';
import type { Sift } from '../app/useSift';
import { age } from '../bits';
import { Lasts } from '../Lasts';
import { Waits } from '../Waits';
import { goLine } from './goLine';

const PAUSE = 150;
/** The names a PR changes, and who else uses the chosen one. ← and → go from name to name. */
export function Uses({ sift }: { sift: Sift }) {
  const { rows, uses, pane, reading, trail, scroll, notices } = sift;
  const { pr } = rows;
  const { name, names, answer, outside, inside, getting, ask, pick } = uses;
  // Going along the names asks only for the one you stop at.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- once for each name that has no answer
    if (!name || answer || getting) return;
    const t = setTimeout(() => ask(name), PAUSE);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [name, !answer, getting, pr?.raw.headRefOid]);
  if (!pr || !name) return null;
  const all = names.includes(name) ? names : [name, ...names];
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') (e.target as HTMLElement).blur();
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key !== 'Escape' && !by) return;
    e.stopPropagation();
    e.preventDefault();
    if (!by) return;
    const next = (all.indexOf(name) + by + all.length) % all.length;
    pick(all[next]!);
    (e.currentTarget.parentElement!.children[next] as HTMLElement).focus();
  };
  const go = async (u: Use) => {
    trail.leave(pr.key);
    const line = { path: u.path, n: u.line, side: 'new' } as const;
    const how = await goLine({ pr, pane, reading, trail, scroll }, { line, text: u.text });
    if (how !== 'there') notices.say('That line is in a part the diff does not show');
  };
  const words = (u: Use) => (
    <>
      <code>{u.text}</code>
      <small>
        {u.path}:{u.line}
      </small>
    </>
  );
  const found = answer?.found;
  const get = (
    <>
      <button type="button" className="btn sm" disabled={!!getting} onClick={uses.getCode}>
        {getting ? 'Getting the code' : 'Get the code of this PR'}
      </button>{' '}
      {getting && <Lasts since={getting} />}
    </>
  );
  return (
    <div className="uses">
      <div className="nms" role="toolbar" aria-label="Names this PR changes">
        {all.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={n === name}
            tabIndex={n === name ? 0 : -1}
            onClick={() => pick(n)}
            onKeyDown={keys}
          >
            {n}
          </button>
        ))}
      </div>
      {!answer && <Waits says="Looking through the code" />}
      {answer?.error && <p>{answer.error}</p>}
      {found === null && (
        <>
          <p>The code of this repository is not on this Mac, so Sift cannot tell who else uses {name}.</p>
          <p>{get}</p>
          <p className="dim">The first time can take a minute. It comes from GitHub, and no AI sees it.</p>
        </>
      )}
      {found && (
        <>
          {found.from && (
            <p>
              From your checkout of {pr.raw.baseRefName}, last changed{' '}
              {age(found.from) === 'today' ? 'today' : `${age(found.from)} ago`}. The files this PR changes are left
              out.
            </p>
          )}
          {outside.length ? (
            <section>
              <h3>In files this PR does not touch</h3>
              <ul>
                {outside.map((u) => (
                  <li key={`${u.path}:${u.line}`}>{words(u)}</li>
                ))}
              </ul>
            </section>
          ) : (
            <p>
              {found.more ? 'None of the first 500 uses is' : `Nothing uses ${name}`} in files this PR does not touch.
            </p>
          )}
          {inside.length > 0 && (
            <section>
              <h3>In the files it changes</h3>
              <ul>
                {inside.map((u) => (
                  <li key={`${u.path}:${u.line}`}>
                    <button type="button" onClick={() => void go(u)}>
                      {words(u)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="dim">
            {found.more && 'These are the first 500. '}Found by name, so something else with the same name counts too.
          </p>
          {found.from && <p>{get}</p>}
        </>
      )}
    </div>
  );
}
