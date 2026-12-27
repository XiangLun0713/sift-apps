import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef } from 'react';
import { Key } from '../Key';
import { Sheet } from '../Sheet';

type Pick = { id: string; name: ReactNode; note?: string; run(): void };
type Props = { title: string; label: string; picks: Pick[]; more?: ReactNode; onClose(): void };
/** A sheet with a few things to choose from, by mouse or with the arrows and ⏎. */
export function Picks({ title, label, picks, more, onClose }: Props) {
  const list = useRef<HTMLDivElement>(null);
  // Before it is drawn, so a key pressed as it appears is not lost.
  useLayoutEffect(() => list.current?.querySelector('button')?.focus(), []);
  const walk = (e: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const all = [...(list.current?.querySelectorAll('button') ?? [])];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + by + all.length) % all.length]?.focus();
  };
  return (
    <Sheet name={label} className="ask" onClose={onClose} onKeyDown={walk}>
      <h3>{title}</h3>
      <div className="picks" ref={list}>
        {picks.map((p) => (
          <button type="button" key={p.id} onClick={p.run}>
            <span>{p.name}</span>
            {p.note && <span className="dim">{p.note}</span>}
          </button>
        ))}
      </div>
      <div className="go">
        {more}
        <button type="button" className="btn bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </div>
    </Sheet>
  );
}
