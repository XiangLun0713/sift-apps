import { type KeyboardEvent, type ReactNode, useId } from 'react';
import { inUse, known } from '../allowed/repos';
import type { Plugin } from '../api';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { Newer } from '../market/open';
import { useOrigin } from '../market/store';
import { called, type Pr } from '../model';
import { PARTS } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { Pick, Switch } from '../settingParts';
import type { Parts } from '../shell/useParts';
import { DOES } from './about';
import { useWrong } from './live';
import { fillsWords } from './places';
import type { Listed, Plugins } from './usePlugins';
import { worksOn } from './where';

/** Nothing when the type checker has seen it as it is. */
const MARKS = { checked: '', unchecked: 'Not checked. ', elsewhere: 'Changed elsewhere, not checked. ' };

/** A part of Sift that can be off. */
export function PartLine({ id, parts }: { id: string; parts: Parts }) {
  const name = SECTIONS[id]!;
  return (
    <li data-part={id}>
      <div className="line">
        <div className="what">
          <b>{name}</b>
          <small className="mid">{PARTS[id]!.does}</small>
        </div>
        <Switch name={`Turn on ${name}`} on={!parts.isOff(id)} onChange={(to) => parts.turnPart(id, to)} />
      </div>
    </li>
  );
}

type Props = { plugin: Listed; plugins: Plugins; sift: Sift; prs: Pr[] };
/** One plugin: its name, what it does and its switch. All else is behind its name. */
export function PluginLine({ plugin, plugins, sift, prs }: Props) {
  const label = useId();
  const about = useId();
  const { id, name, shipped, problem, fills } = plugin;
  const { picked, step, isGone, isOn, flip, undo, remove } = plugins;
  const on = isOn(plugin);
  const open = picked === id && !problem;
  const only = plugins.worksIn(id);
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
  /** A line that changes places loses the cursor. `had` is handed in, because on a Mac a click gives a button no cursor. */
  const move = (by: 1 | -1, had: HTMLElement) => {
    step(id, by);
    onceDrawn(() => had.focus());
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowUp: -1 as const, ArrowDown: 1 as const }[e.key];
    if (!e.altKey || !by || shipped) return;
    e.preventDefault();
    move(by, e.target as HTMLElement);
  };
  const does = shipped ? DOES[name] : origin?.item?.line;
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only listens to the keys of what is in it
    <li data-plugin={id} onKeyDown={keys}>
      <div className="line">
        <button
          type="button"
          className="what"
          aria-expanded={open}
          aria-labelledby={label}
          aria-describedby={about}
          disabled={!!problem}
          onClick={() => plugins.pick(plugin)}
        >
          <b id={label}>{name}</b>
          <span id={about}>
            {problem ? (
              <small className="wrong">{problem}</small>
            ) : (
              <small className="mid">
                {does} {MARKS[plugin.state]}
                {plugin.code && !shipped && `${fillsWords(fills)}.`}
              </small>
            )}
            {on && <Wrong plugin={plugin} prs={prs.filter((pr) => worksOn({ only }, pr))} />}
          </span>
        </button>
        {!problem && plugin.code && (
          <Switch
            name={`Turn on ${name}${shipped ? ', which comes with Sift' : ''}`}
            on={on}
            onChange={(to) => flip(id, to)}
          />
        )}
      </div>
      {!shipped && <Newer sift={sift} kind="plugins" id={id} />}
      {open && (
        <div className="pset">
          {on && <Where plugins={plugins} plugin={plugin} sift={sift} />}
          {shipped ? (
            <p className="mid">Its code stands beside this. Change it, and Sift keeps a copy that is yours.</p>
          ) : (
            <>
              <p className="mid">{origin ? 'From the marketplace.' : 'Made by you, or put in the folder.'}</p>
              <div className="plugmore">
                {plugins.installed.length > 1 && (
                  <>
                    <button type="button" className="btn sm" title="⌥↑" onClick={(e) => move(-1, e.currentTarget)}>
                      Move up
                    </button>
                    <button type="button" className="btn sm" title="⌥↓" onClick={(e) => move(1, e.currentTarget)}>
                      Move down
                    </button>
                  </>
                )}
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
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** All repositories, or only some of those that Sift may touch. */
function Where({ plugins, plugin: { id, name }, sift }: Pick<Props, 'plugins' | 'plugin' | 'sift'>): ReactNode {
  const only = plugins.worksIn(id);
  const all = sift.config.repos ?? (sift.queue.queue ? inUse(sift.queue.queue) : []);
  return (
    // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings a frame of its own
    <div role="group" aria-label={`Where ${name} works`}>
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
