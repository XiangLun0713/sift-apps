import { useEffect, useState } from 'react';
import { api, type Does } from '../api';
import type { Config } from '../config';
import { Shows } from '../pages/Beside';
import { ASKS } from './asks';
import { aiOf, SERVICES } from './services';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything Sift can ask an AI, who gets it, and when. With reading off nothing is asked, and the list says so. */
export function Asked({ config }: { config: Config }) {
  const { reading, about, language } = config;
  const { connected, by, models } = aiOf(config);
  const [does, setDoes] = useState<Does[]>([]);
  const chosen = JSON.stringify([by, connected, models]);
  // The list says enough without the names of the models, so nothing is said when they do not come.
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another choice means other models
  useEffect(() => void api.whoDoesWhat().then(setDoes, () => {}), [chosen]);
  const off = reading === 'off' || !connected.length;
  return (
    <Shows name="What goes where">
      <p className={off ? undefined : 'mid'}>
        {off
          ? 'Nothing goes to an AI. All of this is off.'
          : `Answers are in ${language}${about ? `, by an AI that knows this about you: “${about}”` : ''}.`}
      </p>
      <ul className="asks" data-off={off || undefined}>
        {ASKS.map(({ work, job, what, gets, when }) => {
          const id = by[job];
          const who = id && connected.includes(id) ? id : undefined;
          const said = does.find((d) => d.work === work && d.by === who);
          return (
            <li key={work}>
              <span>{what}</span>
              <span>
                {off
                  ? 'Off'
                  : who
                    ? [SERVICES[who].name, capital(said?.model ?? '')].filter(Boolean).join(', ')
                    : 'Nobody'}
              </span>
              <small>
                {off || !who
                  ? '\u00a0'
                  : `${SERVICES[who].company} gets ${gets}. ${typeof when === 'string' ? when : when[reading]}.`}
              </small>
            </li>
          );
        })}
      </ul>
    </Shows>
  );
}
