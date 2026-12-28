import { useEffect, useState } from 'react';
import type { Sift } from '../app/useSift';
import { ToMarket } from '../market/open';
import { called, type Pr } from '../model';
import { canTurnOff, PARTS } from '../panels/parts';
import { PartLine, PluginLine } from './Lines';
import { Tried } from './Tried';
import type { Listed, Plugins } from './usePlugins';
import './plugins.css';

type Props = { plugins: Plugins; sift: Sift };
const allOf = ({ queue }: Sift): Pr[] => [...queue.items, ...queue.mine].flatMap((i) => i.prs);

/** What you installed, what comes with Sift and can be off, and what the one whose code is open would show. */
export function PluginList({ plugins, sift }: Props) {
  const { installed, shipped, box, write, triedOn, tryOn, forget } = plugins;
  const prs = allOf(sift);
  const pr = prs.find((p) => p.key === triedOn) ?? prs[0];
  useEffect(() => forget, [forget]);
  const line = (p: Listed) => <PluginLine key={p.id} plugin={p} plugins={plugins} sift={sift} prs={prs} />;
  return (
    <>
      <h1>Plugins</h1>
      <p className="mid">
        A plugin reads a PR and adds to what Sift shows, under its own name. It cannot change or hide anything, and it
        gets no network and no files.
      </p>
      <h2>Installed</h2>
      {installed.length > 0 ? (
        <ul className="plugs" aria-label="Installed">
          {installed.map(line)}
        </ul>
      ) : (
        <p className="mid">Nothing is installed yet. Get one that others made, or write your own.</p>
      )}
      <div className="plugmore">
        <ToMarket sift={sift} kind="plugins">
          Get more
        </ToMarket>
        <button type="button" className="btn sm" onClick={() => write()}>
          Write your own
        </button>
        {box.begun.map(({ which, name }) => (
          <button type="button" className="btn sm" key={which} onClick={() => write(which)}>
            Go on with {name || 'the one you began'}
          </button>
        ))}
      </div>
      <h2>Comes with Sift</h2>
      <ul className="plugs" aria-label="Comes with Sift">
        {shipped.map(line)}
        {Object.keys(PARTS)
          .filter(canTurnOff)
          .map((id) => (
            <PartLine key={id} id={id} parts={sift.shell.parts} />
          ))}
      </ul>
      {box.at && <h2>What you would see</h2>}
      {box.at && !pr && <p className="mid">There is no PR to try it on.</p>}
      {box.at && pr && (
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
      )}
    </>
  );
}

/** The preview never gets shorter while the page is open. At the end of the page that would pull the list down under the mouse. */
function keepRoom(box: HTMLElement | null) {
  if (!box) return;
  const grown = new ResizeObserver(() => {
    box.style.minHeight = `${box.getBoundingClientRect().height}px`;
  });
  grown.observe(box);
  return () => grown.disconnect();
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
  const answer = () => {
    if (!writing.source.trim()) return <p className="mid">Write a function first.</p>;
    if (still === undefined) return <p className="mid">Getting it ready</p>;
    if (still === null) return <p className="mid">This cannot be read yet. The errors stand under the code.</p>;
    return <Tried key={pr.key} code={still} pr={pr} />;
  };
  return <div ref={keepRoom}>{answer()}</div>;
}
