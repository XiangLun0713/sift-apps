import { useEffect, useId, useMemo, useRef } from 'react';
import type { Plugin } from '../api';
import { type Box, CodeBox } from '../typed/CodeBox';
import { follow, lineOf } from '../typed/edit';
import type { Fault } from '../typed/rules';
import { type Typed, useCheck, useTyped } from '../typed/useTyped';
import type { Plugins } from './usePlugins';
import { useText } from './useText';

const NONE: Fault[] = [];

/** What stands over the code about the one that runs now. */
function stands(saved: Plugin | undefined, changed: boolean): string {
  if (!saved) return '';
  if (saved.state === 'elsewhere')
    return saved.code
      ? 'Another app changed this. What you saved here last still runs, until you save again.'
      : 'Another app made this. It runs once you save it here.';
  if (saved.state === 'unchecked')
    return changed
      ? 'This is from before Sift knew types. The older one runs until this has no errors and is saved.'
      : 'Not checked, because it is from before Sift knew types. It runs as it is. Change it, and Sift says what is missing.';
  return changed ? 'Not saved yet. The older one still runs.' : '';
}

/** The code of the plugin you are writing. Each has a box of its own, so nothing that ends late lands in another. */
export function PluginCode({ plugins }: { plugins: Plugins }) {
  if (!plugins.box.at) return <p className="mid mnone">Press a plugin to see its code, or write your own.</p>;
  return <OpenCode plugins={plugins} />;
}

/** Holds the type checker, which is large, so it starts with the first code you open. */
function OpenCode({ plugins }: { plugins: Plugins }) {
  const typed = useTyped();
  return <OneCode key={plugins.box.turn} plugins={plugins} typed={typed} />;
}

function OneCode({ plugins, typed }: { plugins: Plugins; typed: Typed }) {
  const { ask, broken } = typed;
  const { box, save } = plugins;
  const { writing, start, lastSaid, setSaid, saved } = box;
  const { name, was } = writing;
  const { text: source, write, flush } = useText(writing.source, (text) => box.write({ source: text }));
  /** Whether the box holds something else than the file or the template. */
  const changed = !!start && (start.source !== source || start.name !== name);
  useCheck(typed, source, setSaid);
  const area = useRef<Box>(null);
  const help = useId();
  // One of these runs as it is until you change it, so nobody is told off for it.
  const old = saved?.state === 'unchecked' && !changed;
  const faults = useMemo(
    () => (old || !lastSaid ? NONE : follow(lastSaid.faults, lastSaid.source, source)),
    [old, lastSaid, source],
  );
  const same = !!saved && !changed && saved.state === 'checked';
  const can = !same && !old && !!name.trim() && !!source.trim();
  const saving = useRef(false);
  const press = async () => {
    const at = area.current?.now();
    if (!can || !at || saving.current) return;
    if (!ask) return plugins.say(broken ?? 'The type checker is still starting. Save again in a moment.');
    saving.current = true;
    flush();
    try {
      const made = await ask('make', at.text, at.from, at.to);
      if (!made) return;
      setSaid(made);
      const now = area.current?.now();
      if (now?.text === at.text) area.current?.put({ text: made.source, from: made.from, to: made.to });
      await save(made, at.text);
    } catch (e) {
      plugins.say(e);
    } finally {
      saving.current = false;
    }
  };
  const latest = useRef(press);
  latest.current = press;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!e.metaKey || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      if (!e.repeat) void latest.current();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
  const startAgain = () => {
    if (!start) return;
    // As one step, so ⌘Z in the box brings your code back.
    area.current?.put({ text: start.source, from: 0, to: 0 });
    box.write(start);
  };
  const count = faults.length;
  const status =
    broken ?? (old ? 'Not checked' : !lastSaid ? (ask ? 'Checking' : 'The type checker is starting') : errors(count));

  return (
    <form
      className="plugcode"
      onBlur={flush}
      onSubmit={(e) => {
        e.preventDefault();
        void press();
      }}
    >
      <div>
        <div className="plughead">
          {was === null ? (
            <input
              className="field"
              aria-label="Name of the plugin"
              placeholder="Name"
              maxLength={40}
              value={name}
              onChange={(e) => box.write({ name: e.target.value })}
            />
          ) : (
            <h2>{name}</h2>
          )}
          <span className="sp" />
          {changed && (
            <button type="button" className="btn bare" onClick={startAgain}>
              {was === null ? 'Start again' : 'Back to the saved one'}
            </button>
          )}
          <button type="submit" className="btn main" disabled={!can}>
            {was === null ? 'Add' : same || old ? 'Saved' : 'Save'}
          </button>
        </div>
        <p className="plugstand mid">{stands(saved, changed)}</p>
      </div>
      <CodeBox
        ref={area}
        label="Code of the plugin"
        describedBy={help}
        value={source}
        onText={write}
        faults={faults}
        ask={ask}
      />
      <div className="tfound">
        <output className={count || broken ? 'wrong' : 'mid'}>{status}</output>
        <ul aria-label="Errors">
          {faults.map((f) => (
            <li key={`${f.from} ${f.text}`}>
              <button type="button" onClick={() => area.current?.go(f.from, f.to)}>
                <span className="mid">Line {lineOf(source, f.from)}</span> {f.text}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p id={help} className="mid">
        Write one function that gets the PR, or an object with <code>fills</code> and <code>run</code>. Point at a name
        to see its type. <kbd>⌃Space</kbd> or <kbd>⌥esc</kbd> shows all that fits. <kbd>Tab</kbd> moves a line, and{' '}
        <kbd>esc</kbd> then <kbd>Tab</kbd> leaves the box. <kbd>⌘S</kbd> saves.
      </p>
    </form>
  );
}
const errors = (n: number) => (n === 0 ? 'No errors' : n === 1 ? '1 error' : `${n} errors`);
