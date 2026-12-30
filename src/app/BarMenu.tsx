import { type ReactNode, useState } from 'react';
import { Chevron } from '../bits';
import { MoreIcon } from '../Icons';
import { Key } from '../Key';
import type { KeyId } from '../keys';
import { useMenu } from '../useMenu';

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
  const { box, button, onKeyDown } = useMenu<HTMLSpanElement>({
    open,
    close: () => setOpen(false),
    back: () => {
      setInto(undefined);
      return !!into;
    },
  });
  const listed = items instanceof Function ? (open ? items() : []) : items;
  const news = told ?? listed.find((i) => i.news)?.news;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- it only listens to the keys of the buttons in it
    <span className="barmenu" ref={box} onKeyDown={onKeyDown}>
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
