import { useEffect, useRef } from 'react';
import { num } from '../../bits';
import { count, type Layer, sayAll, type Words } from './plan';
import type { Stacking } from './useStacking';

/** How much a layer changes, once GitHub has compared it with the one below. */
function Size({ own, layer, below }: { own: Stacking; layer: Layer; below?: Layer }) {
  const look = own.lookOf(layer);
  const was = layer.pr?.baseRefName;
  const into = was && was !== layer.base ? `Into ${layer.base} instead of ${was}.` : `Into ${layer.base}.`;
  if (typeof look === 'string') return <p className="minus">{look}</p>;
  const lines = look?.files?.reduce((n, f) => n + f.add + f.del, 0);
  const size = !look
    ? 'Counting its lines'
    : lines === undefined
      ? 'It changes more files than Sift can count.'
      : `${num(lines)} ${lines === 1 ? 'line' : 'lines'} in ${count(look.files!.length, 'file')}, ${count(look.commits.length, 'commit')}.`;
  return (
    <>
      <p>
        {into} <span className="mid">{size}</span>
      </p>
      {look && !look.commits.length && (
        <p className="unr">
          It adds nothing to {layer.base}, so GitHub can&apos;t have a PR for it. Choose another order.
        </p>
      )}
      {was && was !== layer.base && (
        <p className="mid">Comments and approvals on it can become outdated, because its target changes.</p>
      )}
      {below && !!look?.commits.length && look.behind > 0 && (
        <p className="unr">
          It does not have {look.behind === 1 ? 'the newest commit' : `${num(look.behind)} commits`} of the layer below
          yet. Update it once the stack is there.
        </p>
      )}
    </>
  );
}

/** The whole result before anything goes out. The words of new PRs are written here. */
export function LookOver({ own }: { own: Stacking }) {
  const { layers, joins, steps, way } = own;
  const box = useRef<HTMLElement>(null);
  useEffect(() => (box.current?.querySelector('input') ?? box.current)?.focus(), []);
  const native = steps.some((s) => s.do === 'join');
  const last = layers.length - 1;
  return (
    <>
      <p className="mid">Nothing is on GitHub yet. The bottom layer is first.</p>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, and that needs the cursor */}
      <section className="scroll" ref={box} tabIndex={0} aria-label="The layers">
        {layers.map((l, i) => {
          const bad = own.nameOf(i);
          const write = (w: Partial<Words>) => own.write(l, w);
          return (
            <fieldset key={l.id} className="stacked">
              <legend>
                Layer {i + 1}
                {i === 0 ? ', the bottom' : i === last ? ', the top' : ''}
              </legend>
              {l.pr ? (
                <p>
                  <b>{l.title}</b> <span className="mid">#{l.pr.number}</span>
                </p>
              ) : (
                <>
                  <label>
                    Branch
                    {i === last ? (
                      <span className="mono">{l.branch}</span>
                    ) : (
                      <input
                        className="mono"
                        value={l.branch}
                        spellCheck={false}
                        onChange={(e) => write({ name: e.target.value })}
                      />
                    )}
                  </label>
                  {bad && <p className="minus">{bad}</p>}
                  <label>
                    Title
                    <input value={l.title} onChange={(e) => write({ title: e.target.value })} />
                  </label>
                  <label>
                    Description
                    <textarea rows={3} value={l.body} onChange={(e) => write({ body: e.target.value })} />
                  </label>
                </>
              )}
              <Size own={own} layer={l} below={layers[i - 1]} />
            </fieldset>
          );
        })}
      </section>
      {way === 'branch' && (
        <label className="check">
          <span>As drafts</span>
          <input type="checkbox" checked={own.draft} onChange={(e) => own.setDraft(e.target.checked)} />
        </label>
      )}
      <div className="price">
        <p>
          <b>{sayAll(steps)}</b>
        </p>
        <p className="mid">
          {native
            ? 'GitHub then shows them as one stack.'
            : `${joins === false ? 'This repository has no stacks on GitHub, so they' : 'They'} are ordinary PRs, each into the one below.`}
        </p>
        {typeof joins === 'string' && <p className="minus">Sift could not ask about stacks on GitHub. {joins}</p>}
        {!own.running.free && <p className="unr">Finish or leave the stack you began first. It is in your list.</p>}
      </div>
    </>
  );
}
