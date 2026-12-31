import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import type { Config } from '../config';
import './pages.css';

/** What came of a change, said on the page it was made on. Once you have left that page, it is said in the window. */
function useSaid(say: (m: unknown) => void) {
  const [said, setSaid] = useState('');
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const tell = useCallback((m: unknown) => (here.current ? setSaid(String(m)) : say(m)), [say]);
  return [said, tell] as const;
}

/** A change starts from `config`: what you chose, also when that is not saved yet. */
export type Tools = { config: Config; save(next: Config): void; tell(m: unknown): void };
type Props = { sift: Pick<Sift, 'chosen' | 'onConfig' | 'notices'>; name: string; children(tools: Tools): ReactNode };
/** One page of settings: its name, what is on it, and at its foot what goes wrong. Only `Frame` draws it, around every page. */
export function SettingPage({ sift: { chosen: config, onConfig, notices }, name, children }: Props) {
  const [said, tell] = useSaid(notices.say);
  const save = (next: Config) => {
    tell('');
    onConfig(next).catch(tell);
  };
  return (
    <div className="setpage">
      <h1>{name}</h1>
      {children({ config, save, tell })}
      {said && <output className="said">{said}</output>}
    </div>
  );
}
