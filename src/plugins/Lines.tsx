import { type KeyboardEvent, type ReactNode, useId } from 'react';
import { known } from '../allowed/repos';
import type { Plugin } from '../api';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { GripIcon } from '../Icons';
import { Newer } from '../market/open';
import { useOrigin } from '../market/store';
import { called, type Pr } from '../model';
import type { Stand } from '../panels/memory';
import { Pick, Switch } from '../settingParts';
import { useWrong } from './live';
import { fillsWords } from './places';
import type { Listed, Plugins } from './usePlugins';
import type { useSort } from './useSort';

/** Nothing when the type checker has seen it as it is. */
const MARKS = { checked: '', unchecked: 'Not checked. ', elsewhere: 'Changed elsewhere, not checked. ' };

type Props = { plugin: Listed; plugins: Plugins; sift: Sift; prs: Pr[]; sort: ReturnType<typeof useSort> };
/** One plugin: what you move it by, its name, what it does and its switch. All else is behind its name. */
export function PluginLine({ plugin, plugins, sift, prs, sort }: Props) {
  const label = useId();
  const about = useId();
  const { id, name, problem, fills } = plugin;
  const { picked, installed, moveTo, isGone, isOn, flip, undo, remove } = plugins;
  const on = isOn(plugin);
  const open = picked === id && !problem;
  const origin = useOrigin('plugins', id);
  /** What was pressed goes away with its line's other form, so the cursor goes to what stands there now. */
  const then = (done: Promise<void>, to: string) =>
    void done.then(() => onceDrawn(() => document.querySelector<HTMLElement>(`[data-plugin="${id}"] ${to}`)?.focus()));
  if (isGone(id))
    return (
      <li data-plugin={id}>
        <div className="line">
          <span className="what mid">{name} is removed</span>
          <button type="button" className="btn sm" aria-label={`Undo, ${name}`} onClick={() => then(undo(id), '.what')}>
            Undo
          </button>
        </div>
      </li>
    );
  /** With ⌥ from anywhere in the line, and without it from what you drag it by. */
  const keys = (e: KeyboardEvent) => {
    const at = installed.findIndex((p) => p.id === id);
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: installed.length - 1 }[e.key];
    const had = e.target as HTMLElement;
    if (to === undefined || e.metaKey || !(e.altKey ? e.key.startsWith('Arrow') : had.closest('.pgrip'))) return;
    e.preventDefault();
    e.stopPropagation();
    moveTo(id, to);
    // A line that changes places loses the cursor.
    onceDrawn(() => had.focus());
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only listens to the keys of what is in it
    <li data-plugin={id} data-held={sort.held === id || undefined} onKeyDown={keys}>
      <div className="line">
        {installed.length > 1 && (
          <button
            type="button"
            className="pgrip"
            aria-label={`Move ${name}`}
            title="Drag it, or press ↑ and ↓"
            onPointerDown={sort.start(id)}
          >
            <GripIcon />
          </button>
        )}
        <button
          type="button"
          className="what"
          aria-expanded={open}
          aria-labelledby={label}
          aria-describedby={about}
          disabled={!!problem}
          onPointerDown={sort.start(id)}
          onClick={(e) => {
            if (!e.detail || !sort.dragged.current) plugins.pick(plugin);
          }}
        >
          <b id={label}>{name}</b>
          <span id={about}>
            {problem ? (
              <small className="wrong">{problem}</small>
            ) : (
              <small className="mid">
                {origin?.item?.line} {MARKS[plugin.state]}
                {plugin.code && `${fillsWords(fills)}.`}
              </small>
            )}
            {on && <Wrong plugin={plugin} prs={prs.filter((pr) => plugins.worksHere(id, pr))} />}
          </span>
        </button>
        {!problem && plugin.code && <Switch name={`Turn on ${name}`} on={on} onChange={(to) => flip(id, to)} />}
      </div>
      <Newer sift={sift} kind="plugins" id={id} />
      {open && (
        <div className="pset">
          {on && !plugins.repo && <Where plugins={plugins} plugin={plugin} />}
          {on && fills.includes('panel') && <Stands plugins={plugins} plugin={plugin} />}
          <p className="mid">{origin ? 'From the marketplace.' : 'Made by you, or put in the folder.'}</p>
          <div className="plugmore">
            <button type="button" className="btn sm" onClick={plugins.openFolder}>
              Open the folder
            </button>
            <button
              type="button"
              className="btn sm"
              aria-label={`Remove ${name}`}
              onClick={() => then(remove(id), '.btn')}
            >
              Remove
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

const STANDS: Record<Stand, string> = {
  brief: 'In the brief',
  left: 'Left',
  middle: 'Middle',
  right: 'Right',
  bottom: 'Bottom',
};
/** Where its own panel stands, without going to a PR first. */
const Stands = ({ plugins, plugin: { id, name } }: Pick<Props, 'plugins' | 'plugin'>) => (
  // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings a frame of its own
  <div role="group" aria-label={`Where the panel of ${name} stands`} className="pstands">
    <span className="mid">Its panel</span>
    <Pick value={plugins.stands(id) ?? ('' as Stand)} names={STANDS} onPick={(to) => plugins.stand(id, to)} />
  </div>
);

/** All repositories, or only some of those that Sift may touch. One with its own list is not asked here. */
function Where({ plugins, plugin: { id, name } }: Pick<Props, 'plugins' | 'plugin'>): ReactNode {
  const only = plugins.worksIn(id);
  const all = plugins.repos.filter((r) => !known(plugins.owners, r));
  return (
    // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings a frame of its own
    <div role="group" aria-label={`Where ${name} works`} className="pstands">
      <span className="mid">Works in</span>
      <Pick
        value={only ? 'some' : 'all'}
        names={{ all: 'All repositories', some: 'Only some' }}
        onPick={(v) => plugins.setWorksIn(id, v === 'all' ? undefined : (only ?? []))}
      />
      {only && !only.length && <p className="mid">It works nowhere yet. Choose at least one.</p>}
      {only && (
        <div className="where-in owners">
          {all.map((repo) => {
            const has = known(only, repo);
            return (
              <label key={repo}>
                <input
                  type="checkbox"
                  aria-label={repo}
                  checked={!!has}
                  onChange={() => plugins.setWorksIn(id, has ? only.filter((r) => r !== has) : [...only, repo])}
                />
                {repo}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The first thing that went wrong with a plugin that is on, so that nothing is thrown away in silence. */
function Wrong({ plugin, prs }: { plugin: Plugin; prs: Pr[] }) {
  const { first, more } = useWrong(plugin.code, prs);
  if (!first) return null;
  return (
    <small className="wrong">
      {first.key && `${called(first.key)}: `}
      {first.what}
      {more > 0 && ` The same or more on ${more} other ${more === 1 ? 'PR' : 'PRs'}.`}
    </small>
  );
}
