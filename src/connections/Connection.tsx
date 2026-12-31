import type { ReactNode } from 'react';
import { Chevron } from '../bits';
import type { State } from './states';
import './connections.css';

/** How something is, as a sign and in words. */
export const Says = ({ state: { says, help, off } }: { state: State }) => (
  <span className={`checked ${help ? 'amiss' : off ? 'off' : 'good'}`}>{says}</span>
);

type Props = { name: string; note: string; state: State; children: ReactNode };
/** One thing that Sift is connected to: what it is and whether it works, with its own settings folded in it. */
export const Connection = ({ name, note, state, children }: Props) => (
  <details className="conn" data-setting={name}>
    <summary>
      <Chevron />
      <b>{name}</b>
      <small>{state.help ? `${state.help}.` : note}</small>
      <Says state={state} />
    </summary>
    <div className="inconn">{children}</div>
  </details>
);
