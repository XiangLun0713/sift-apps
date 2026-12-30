import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Chevron } from '../bits';
import { MoreIcon } from '../Icons';
import { Key } from '../Key';
import type { KeyId } from '../keys';

export type BarItem = {
  name: string;
  id?: KeyId;
  icon?: ReactNode;
  /** One of several, and whether it is the one you have. */
  on?: boolean;
  /** `on` is a switch of its own, and not one of several. */
  flips?: boolean;
  /** In pale words at its end. */
  says?: string;
  /** A line over it. */
  line?: boolean;
  run?(): void;
  /** Choices of its own, which take the place of the menu. */
  menu?: BarItem[];
  open?: boolean;
  news?: string;
};
type Props = {
  /** As a function, they are asked for only once the menu opens. */
  items: BarItem[] | (() => BarItem[]);
  news?: string;
  name?: string;
  /** What stands on the button. */
  children?: ReactNode;
  className?: string;
};

const toFirst = (menu: HTMLElement | null) =>
  (
    menu?.querySelector<HTMLElement>('[aria-checked=true]') ?? menu?.querySelector<HTMLElement>('[role^=menuitem]')
  )?.focus();

/** A button in the title bar that opens a menu. By itself it holds what the bar has no room for, always in the same order. */
export function BarMenu({
  items,
  news: told,
  name = 'More',
  children = <MoreIcon />,
  className = 'btn bare ico',
}: Props) {
  const [open, setOpen] = useState(false);
  /** The item whose choices show. */
  const [into, setInto] = useState<BarItem>();
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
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
      if (into) return setInto(undefined);
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
    else if (by) {
      e.preventDefault();
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])];
      const now = all.indexOf(document.activeElement as HTMLElement);
      all[(now + by + all.length) % all.length]?.focus();
    }
  };
  const listed = items instanceof Function ? (open ? items() : []) : items;
  const news = told ?? listed.find((i) => i.news)?.news;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- it only listens to the keys of the buttons in it
    <span className="barmenu" ref={box} onKeyDown={key}>
      <button
        type="button"
        ref={button}
        className={`${className}${news ? ' fresh' : ''}`}
        aria-label={name}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setInto(undefined);
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {open && (
        <div key={into?.name} ref={toFirst} className="pop" role="menu" aria-label={into?.name ?? name}>
          {(into?.menu ?? listed).map((i) => (
            <button
              type="button"
              className={`o${i.line ? ' lined' : ''}`}
              role={i.on === undefined ? 'menuitem' : i.flips ? 'menuitemcheckbox' : 'menuitemradio'}
              aria-checked={i.on}
              key={i.name}
              aria-haspopup={i.menu && 'menu'}
              onClick={() => {
                if (i.menu) return setInto(i);
                setOpen(false);
                // The choice goes away with the menu, and the cursor may not get lost.
                button.current?.focus();
                i.run?.();
              }}
            >
              {i.on !== undefined && (
                <span className="ck" aria-hidden="true">
                  {i.on && '✓'}
                </span>
              )}
              {i.icon}
              <span className="z">{i.name}</span>
              {i.news && <span className="dim">{i.news}</span>}
              {i.says && <span className="dim">{i.says}</span>}
              {i.menu ? <Chevron /> : i.id && <Key id={i.id} />}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
