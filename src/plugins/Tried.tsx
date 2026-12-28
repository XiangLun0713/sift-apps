import type { Adds, Part, PluginPlace } from '../api';
import type { Pr } from '../model';
import { Parts } from './Drawn';
import { useSaid } from './live';
import { HEADS } from './places';

/** The words for the list and the marks on the code as parts, so that all places look the same here. */
function partsOf(adds: Adds, place: PluginPlace): Part[] {
  if (place === 'list') return adds.list.length ? [{ text: adds.list.join(', ') }] : [];
  if (place === 'code') return adds.code.map(({ text, path, line }) => ({ text, at: { path, line } }));
  return adds[place];
}

/** What the code you are writing says about a PR, place by place, and what Sift would throw away. */
export function Tried({ code, pr }: { code: string; pr: Pr }) {
  // Its answer is not kept, because half a plugin is not worth it.
  const said = useSaid(code, pr, false);
  if (!said || 'problem' in said) return <Parts said={said} parts={[]} pr={pr} />;
  const { fills, problems } = said.adds;
  const plain = fills.length === 1 && fills[0] === 'panel';
  return (
    <>
      {fills.map((place) => (
        <section key={place} className="tried">
          {!plain && <h3>{HEADS[place]}</h3>}
          <Parts said={said} parts={partsOf(said.adds, place)} pr={pr} />
        </section>
      ))}
      {problems.map((p) => (
        <p key={p} className="wrong">
          {p}
        </p>
      ))}
    </>
  );
}
