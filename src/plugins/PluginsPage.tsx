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
/** Nothing when the type checker has seen it as it is. */
const MARKS = { checked: '', unchecked: 'Not checked', elsewhere: 'Changed elsewhere, not checked' };
const allOf = ({ queue }: Sift): Pr[] => [...queue.items, ...queue.mine].flatMap((i) => i.prs);

/** Your plugins and the examples, and what the one you are writing would show. */
export function PluginList({ plugins, sift }: Props) {
  const { all, examples, box, triedOn, tryOn } = plugins;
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
              aria-pressed={box.at === `mine ${p.name}`}
              disabled={!!p.problem}
              onClick={() => box.open(`mine ${p.name}`)}
            >
              {p.name}
              {p.problem ? (
                <small className="wrong">{p.problem}</small>
              ) : (
                <small className="mid">
                  {[MARKS[p.state], p.code && fillsWords(p.fills)].filter(Boolean).join('. ')}
                </small>
              )}
              {plugins.isOn(p.name) && !p.problem && <Wrong plugin={p} prs={prs} />}
            </button>
            {!p.problem && p.code && (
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
            <button type="button" aria-pressed={box.at === `new ${p.name}`} onClick={() => box.open(`new ${p.name}`)}>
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
      {called(first.key)}: {first.what}
      {more > 0 && ` The same or more on ${more} other ${more === 1 ? 'PR' : 'PRs'}.`}
    </small>
  );
}

/** Runs what you are writing, once you stop typing for a moment. */
function Try({ plugins: { box }, pr }: { plugins: Plugins; pr: Pr }) {
  const { writing, said, saved } = box;
  // Until the type checker has made the code of a new one, what stands here is about the one before.
  const same = saved?.source === writing.source && saved.state !== 'elsewhere' && saved.code;
  const code = same || (said ? said.code : undefined);
  const [still, setStill] = useState(code);
  useEffect(() => {
    if (code === undefined) return;
    const t = setTimeout(() => setStill(code), 300);
    return () => clearTimeout(t);
  }, [code]);
  if (!writing.source.trim()) return <p className="mid">Write a function first.</p>;
  if (still === undefined) return <p className="mid">Getting it ready</p>;
  if (still === null) return <p className="mid">This cannot be read yet. The errors stand under the code.</p>;
  return <Tried key={pr.key} code={still} pr={pr} />;
}
