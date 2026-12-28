import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import type { Config } from '../config';
import './pages.css';

/** What came of a change, said on the page it was made on. Once you have left that page, it is said in the window. */
export function useSaid(say: (m: unknown) => void) {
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

export type Tools = { save(next: Config): void; tell(m: unknown): void };
type Props = { sift: Sift; name: string; children(tools: Tools): ReactNode };
/** One page of settings. Each change is kept at once, and what goes wrong stands at its foot. */
export function SettingPage({ sift: { onConfig, notices }, name, children }: Props) {
  const [said, tell] = useSaid(notices.say);
  const save = (next: Config) => {
    tell('');
    onConfig(next).catch(tell);
  };
  return (
    <div className="setpage">
      <h1>{name}</h1>
      {children({ save, tell })}
      {said && <output className="said">{said}</output>}
    </div>
  );
}
