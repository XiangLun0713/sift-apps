import { type KeyboardEvent, type ReactNode, useId } from 'react';
import { inUse, known } from '../allowed/repos';
import type { Plugin } from '../api';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { GripIcon } from '../Icons';
import { Newer } from '../market/open';
import { useOrigin } from '../market/store';
import { called, type Pr } from '../model';
import { CORE } from '../panels/layouts';
import { canTurnOff, PARTS } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { Pick, Switch } from '../settingParts';
import type { Parts } from '../shell/useParts';
import { DOES } from './about';
import { useWrong } from './live';
import { fillsWords } from './places';
import type { Listed, Plugins } from './usePlugins';
import type { Sort } from './useSort';
import { worksOn } from './where';

/** Nothing when the type checker has seen it as it is. */
const MARKS = { checked: '', unchecked: 'Not checked. ', elsewhere: 'Changed elsewhere, not checked. ' };

/** Where a line comes from. Sift says it, and nothing in a plugin can. */
const Mark = ({ children }: { children: string }) => <small className="kind">{children}</small>;

const NAMES: Record<string, string> = { ...CORE, ...SECTIONS };
/** A part of Sift itself. It has its fixed place in the list, and can't be removed. */
export function PartLine({ id, parts, moves }: { id: string; parts: Parts; moves: Sift['moves'] }) {
  const name = NAMES[id]!;
  const { does, page } = PARTS[id]!;
  return (
    <li data-part={id}>
      <div className="line">
        <div className="what">
          <b>{name}</b> <Mark>Built in</Mark>
          <small className="mid">
            {does} {fillsWords(['panel'])}.
          </small>
        </div>
        {canTurnOff(id) ? (
          <Switch name={`Turn on ${name}`} on={!parts.isOff(id)} onChange={(to) => parts.turnPart(id, to)} />
        ) : page ? (
          <button type="button" className="btn sm" onClick={() => moves.openPage(page)}>
            Open its settings
          </button>
        ) : (
          <small className="mid">Always on</small>
        )}
      </div>
    </li>
  );
}

type Props = { plugin: Listed; plugins: Plugins; sift: Sift; prs: Pr[]; sort: Sort };
export function PluginLine({ plugin, plugins, sift, prs, sort }: Props) {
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
      <li data-plugin={id} className={sort.look(id)}>
        <div className="line">
          <span className="what mid">{name} is removed</span>
          <button type="button" className="btn sm" aria-label={`Undo, ${name}`} onClick={() => then(undo(id), '.what')}>
            Undo
          </button>
        </div>
      </li>
    );
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowUp: -1 as const, ArrowDown: 1 as const }[e.key];
    if (!e.altKey || !by) return;
    e.preventDefault();
    const had = document.activeElement as HTMLElement | null;
    step(id, by);
    // A line that changes places loses the cursor.
    onceDrawn(() => had?.focus());
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only listens to the keys of what is in it
    <li data-plugin={id} className={sort.look(id)} onKeyDown={keys}>
      <div className="line">
        <button
          type="button"
          className="handle"
          aria-label={`Move ${name}`}
          title="Drag it, or press ⌥↑ and ⌥↓"
          onPointerDown={sort.start(id)}
        >
          <GripIcon />
        </button>
        <button
          type="button"
          className="what"
          aria-pressed={open}
          aria-labelledby={label}
          aria-describedby={about}
          disabled={!!problem}
          onClick={() => plugins.pick(plugin)}
        >
          <span id={label}>
            <b>{name}</b> <Mark>{shipped ? 'Comes with Sift' : origin ? 'From the marketplace' : 'Yours'}</Mark>
          </span>
          <span id={about}>
            {problem ? (
              <small className="wrong">{problem}</small>
            ) : (
              <>
                <small className="mid">
                  {shipped && DOES[name]} {MARKS[plugin.state]}
                  {plugin.code && `${fillsWords(fills)}.`}
                </small>
                {only && (
                  <small className="mid">{only.length ? `Works in ${only.join(', ')}` : 'Works nowhere yet'}</small>
                )}
              </>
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
      {open && (on || !shipped) && (
        <div className="pset">
          {on && <Where plugins={plugins} plugin={plugin} sift={sift} />}
          {!shipped && (
            <button
              type="button"
              className="btn sm"
              aria-label={`Remove ${name}`}
              onClick={() => then(remove(id), '.btn')}
            >
              Remove
            </button>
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
