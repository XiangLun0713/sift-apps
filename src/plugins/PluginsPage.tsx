import { useEffect, useState } from 'react';
import type { Plugin } from '../api';
import type { Sift } from '../app/useSift';
import { called, type Pr } from '../model';
import { Switch } from '../settingParts';
import { useWrong } from './live';
import { fillsWords } from './places';
import { Tried } from './Tried';
import type { Plugins } from './usePlugins';
import './plugins.css';

type Props = { plugins: Plugins; sift: Sift };
const allOf = ({ queue }: Sift): Pr[] => [...queue.items, ...queue.mine].flatMap((i) => i.prs);

/** Your plugins and the examples, and what the one you are writing would show. */
export function PluginList({ plugins, sift }: Props) {
  const { all, examples, writing, setWriting, triedOn, tryOn } = plugins;
  const prs = allOf(sift);
  const pr = prs.find((p) => p.key === triedOn) ?? prs[0];
  return (
    <>
      <h1>Plugins</h1>
      <p className="mid">
        A plugin reads a PR and adds to what Sift shows, under its own name. It cannot change or hide anything. It sees
        the code, so it gets no network, no files and nothing it could act with.
      </p>
      <h2>Yours</h2>
      {!all.length && <p className="mid">You have none yet. Start from an example, and save it.</p>}
      <ul className="plugs">
        {all.map((p) => (
          <li key={p.name}>
            <button
              type="button"
              aria-pressed={writing.was !== null && writing.name === p.name}
              disabled={!!p.problem}
              onClick={() => setWriting({ name: p.name, code: p.code, was: p.code })}
            >
              {p.name}
              {p.problem ? (
                <small className="wrong">{p.problem}</small>
              ) : (
                <small className="mid">{fillsWords(p.fills)}</small>
              )}
              {plugins.isOn(p.name) && !p.problem && <Wrong plugin={p} prs={prs} />}
            </button>
            {!p.problem && (
              <Switch
                name={`Turn on ${p.name}`}
                on={plugins.isOn(p.name)}
                onChange={(to) => plugins.flip(p.name, to)}
              />
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn sm" onClick={plugins.openFolder}>
        Open the folder
      </button>
      <h2>Examples</h2>
      <ul className="plugs">
        {examples.map((p) => (
          <li key={p.name}>
            <button
              type="button"
              aria-pressed={writing.was === null && writing.name === p.name}
              onClick={() => setWriting({ name: p.name, code: p.code, was: null })}
            >
              {p.name}
              <small className="mid">{fillsWords(p.fills)}</small>
            </button>
          </li>
        ))}
      </ul>
      <h2>What you would see</h2>
      {pr ? (
        <>
          <label className="tryon mid">
            On
            <select value={pr.key} onChange={(e) => tryOn(e.target.value)}>
              {prs.map((p) => (
                <option key={p.key} value={p.key}>
                  {called(p.key)} {p.title}
                </option>
              ))}
            </select>
          </label>
          <Try plugins={plugins} pr={pr} />
        </>
      ) : (
        <p className="mid">There is no PR to try it on.</p>
      )}
    </>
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

/** Runs what you are writing, once you stop typing for a moment. */
function Try({ plugins, pr }: { plugins: Plugins; pr: Pr }) {
  const { code } = plugins.writing;
  const [still, setStill] = useState(code);
  useEffect(() => {
    const t = setTimeout(() => setStill(code), 300);
    return () => clearTimeout(t);
  }, [code]);
  return still.trim() ? <Tried key={pr.key} code={still} pr={pr} /> : <p className="mid">Write a function first.</p>;
}

/** The code of the plugin you are writing. */
export function PluginCode({ plugins }: { plugins: Plugins }) {
  const { writing, setWriting, save, remove } = plugins;
  const { name, code, was } = writing;
  const same = code === was;
  return (
    <form
      className="plugcode"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="plughead">
        {was === null ? (
          <input
            className="field"
            aria-label="Name of the plugin"
            placeholder="Name"
            maxLength={40}
            value={name}
            onChange={(e) => setWriting({ ...writing, name: e.target.value })}
          />
        ) : (
          <h2>{name}</h2>
        )}
        <span className="sp" />
        {was !== null && (
          <button type="button" className="btn bare" onClick={() => void remove(name)}>
            Remove
          </button>
        )}
        <button type="submit" className="btn main" disabled={same || !name.trim() || !code.trim()}>
          {was === null ? 'Add' : same ? 'Saved' : 'Save'}
        </button>
      </div>
      <textarea
        aria-label="Code of the plugin"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        value={code}
        onChange={(e) => setWriting({ ...writing, code: e.target.value })}
      />
      <div className="mid">
        <p>
          It gets <code>id</code>, <code>repo</code>, <code>title</code>, <code>by</code>, <code>risk</code> and{' '}
          <code>files</code>, each with its <code>path</code>, the lines <code>added</code> and <code>removed</code>,
          and in <code>addedAt</code> the numbers of the added ones.
        </p>
        <p>
          It gives back a list of <code>{"{ text: '' }"}</code>, <code>{"{ big: 1, label: '' }"}</code>,{' '}
          <code>{"{ list: [''] }"}</code> or <code>{"{ bars: [['', 1]] }"}</code>. With{' '}
          <code>{"at: { path: '', line: 1 }"}</code> a part leads to a line.
        </p>
        <p>
          To fill other places, write{' '}
          <code>{"{ fills: ['list', 'code'], run: (pr) => ({ list: [], code: [] }) }"}</code>. The places are{' '}
          <code>panel</code>, <code>brief</code>, <code>comments</code>, <code>log</code>, <code>list</code> for two
          short words and <code>code</code> for marks such as <code>{"{ path: '', line: 1, text: '' }"}</code>.
        </p>
      </div>
    </form>
  );
}
