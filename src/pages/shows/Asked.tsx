import { useEffect, useState } from 'react';
import { api, type Does } from '../../api';
import type { Config } from '../../config';
import { Shows } from '../Beside';
import { ASKS } from './asks';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What Claude does, when, and with which model. With Claude off nothing is asked, and the list says so. */
export function Asked({ config: { reading, about, language } }: { config: Config }) {
  const [does, setDoes] = useState<Does[]>([]);
  // The list says enough without the names of the models, so nothing is said when they do not come.
  useEffect(() => void api.whoDoesWhat().then(setDoes, () => {}), []);
  const off = reading === 'off';
  return (
    <Shows name="What goes to Claude">
      <p className={off ? undefined : 'mid'}>
        {off
          ? 'Nothing goes to Claude. All of this is off.'
          : `It answers in ${language}${about ? `, and knows this about you: “${about}”` : ''}.`}
      </p>
      <ul className="asks" data-off={off || undefined}>
        {ASKS.map(({ work, what, when }) => (
          <li key={work}>
            <span>{what}</span>
            <span>{off ? 'Off' : capital(does.find((d) => d.work === work)?.model ?? '')}</span>
            <small>{off ? '\u00a0' : typeof when === 'string' ? when : when[reading]}</small>
          </li>
        ))}
      </ul>
    </Shows>
  );
}
