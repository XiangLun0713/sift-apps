import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { MoreIcon } from '../Icons';
import { Key } from '../Key';
import type { KeyId } from '../keys';

export type BarItem = { name: string; id: KeyId; icon: ReactNode; run(): void; open?: boolean; news?: string };

/** What the title bar has no room for, always in the same order. */
export function BarMenu({ items }: { items: BarItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const close = () => setOpen(false);
    const beside = (e: PointerEvent) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) close();
    };
    addEventListener('pointerdown', beside, true);
    addEventListener('resize', close);
    return () => {
      removeEventListener('pointerdown', beside, true);
      removeEventListener('resize', close);
    };
  }, [open]);
  const key = (e: KeyboardEvent) => {
    if (!open || e.metaKey) return;
    // While it is open, no key may reach the PR behind it.
    e.stopPropagation();
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
    else if (by) {
      e.preventDefault();
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
      const now = all.indexOf(document.activeElement as HTMLElement);
      all[(now + by + all.length) % all.length]?.focus();
    }
  };
  const news = items.find((i) => i.news)?.news;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- it only listens to the keys of the buttons in it
    <span className="barmenu" ref={box} onKeyDown={key}>
      <button
        type="button"
        ref={button}
        className={`btn bare ico${news ? ' fresh' : ''}`}
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div className="pop" role="menu" aria-label="More">
          {items.map((i) => (
            <button
              type="button"
              className="o"
              role="menuitem"
              key={i.name}
              onClick={() => {
                setOpen(false);
                i.run();
              }}
            >
              {i.icon}
              <span className="z">{i.name}</span>
              {i.news && <span className="dim">{i.news}</span>}
              <Key id={i.id} />
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
