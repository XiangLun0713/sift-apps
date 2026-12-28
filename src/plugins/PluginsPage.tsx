import { useEffect, useState } from 'react';
import type { Sift } from '../app/useSift';
import { called, type Pr } from '../model';
import { Switch } from '../settingParts';
import { Drawn } from './Drawn';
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
        A plugin is one function. A PR goes in, and a section in the brief comes out. It sees the code, so it gets no
        network, no files and nothing it could act with.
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
              {p.problem && <small className="wrong">{p.problem}</small>}
            </button>
            {!p.problem && (
              <Switch
                name={`Show ${p.name} in the brief`}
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

/** Runs what you are writing, once you stop typing for a moment. */
function Try({ plugins, pr }: { plugins: Plugins; pr: Pr }) {
  const { code } = plugins.writing;
  const [still, setStill] = useState(code);
  useEffect(() => {
    const t = setTimeout(() => setStill(code), 300);
    return () => clearTimeout(t);
  }, [code]);
  return still.trim() ? (
    <Drawn key={pr.key} runs={plugins.runs} code={still} pr={pr} writing />
  ) : (
    <p className="mid">Write a function first.</p>
  );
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
          {was === null ? 'Add to the brief' : same ? 'Saved' : 'Save'}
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
          <code>files</code>, each with its <code>path</code> and the lines <code>added</code> and <code>removed</code>.
        </p>
        <p>
          It gives back a list of <code>{"{ text: '' }"}</code>, <code>{"{ big: 1, label: '' }"}</code>,{' '}
          <code>{"{ list: [''] }"}</code> or <code>{"{ bars: [['', 1]] }"}</code>.
        </p>
      </div>
    </form>
  );
}
