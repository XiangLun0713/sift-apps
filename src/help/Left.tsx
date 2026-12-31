import type { Sift } from '../app/useSift';
import { PAGE, useFacts } from '../start/useStart';

const NAMES = { github: 'GitHub', repos: 'Repositories', ai: 'AI services', review: 'First review' } as const;

/** What is left of a first start, for who is new. It goes once all of it is done. */
export function Left({ sift }: { sift: Sift }) {
  const { stage, facts, all } = useFacts(sift);
  if (all || (stage !== 'new' && stage !== 'look')) return null;
  return (
    <section className="leftover">
      <h4>Getting started</h4>
      <ul>
        {(Object.keys(NAMES) as (keyof typeof NAMES)[]).map((f) => (
          <li key={f} data-ok={facts[f] || undefined} aria-label={`${NAMES[f]}, ${facts[f] ? 'done' : 'not yet'}`}>
            {NAMES[f]}
          </li>
        ))}
      </ul>
      <button type="button" className="btn sm" onClick={() => sift.moves.openPage(PAGE)}>
        See what is left
      </button>
    </section>
  );
}
