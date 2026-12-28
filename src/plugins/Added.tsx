import { useState } from 'react';
import type { Part } from '../api';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { By } from './By';
import { Parts } from './Drawn';
import { goTo } from './goTo';
import { runs, useFillers, useSaid } from './live';
import './plugins.css';

type Place = 'brief' | 'comments' | 'log';
type Props = { sift: Sift; pr: Pr; place: Place };

/** What plugins add at the end of a panel, all of it in one block and each under its name. */
export function Added({ sift, pr, place }: Props) {
  const plugins = useFillers(place, pr);
  if (!plugins.length) return null;
  return (
    <div className={`added ${place}`}>
      {plugins.map(({ id, name, code }) => (
        <One key={`${id} ${code}`} name={name} code={code} sift={sift} pr={pr} place={place} />
      ))}
    </div>
  );
}

/** One that has not spoken yet gets a room that does not grow, so its answer moves nothing below it. */
function One({ name, code, sift, pr, place }: Props & { name: string; code: string }) {
  const [late] = useState(() => !runs.saidOn(code, pr));
  const said = useSaid(code, pr, true);
  const parts: Part[] = said && 'adds' in said ? said.adds[place] : [];
  if (!late && said && 'adds' in said && !parts.length) return null;
  return (
    <section className={late ? 'late' : undefined} aria-label={`From the plugin ${name}`}>
      <h3>
        <By name={name} />
      </h3>
      <Parts said={said} parts={parts} pr={pr} onGo={goTo(sift, pr)} />
    </section>
  );
}
