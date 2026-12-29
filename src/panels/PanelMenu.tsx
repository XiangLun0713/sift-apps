import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { MoreIcon } from '../Icons';
import { Key } from '../Key';
import type { KeyId } from '../keys';
import { enter, follow } from './follow';
import { isCore, type Place, placeOf, PLACES } from './layouts';
import { FOLDS, numberOf } from './numbers';

export const PLACE_NAMES: Record<Place, string> = { left: 'Left', middle: 'Middle', right: 'Right', bottom: 'Bottom' };
export const SIDES: Record<Place, string> = {
  left: 'the left side',
  middle: 'the middle',
  right: 'the right side',
  bottom: 'the bottom',
};
export const AT: Record<Place, string> = { left: 'on', middle: 'in', right: 'on', bottom: 'at' };
type Choice = { name: string; key?: KeyId; on?: boolean; run(): void };

/** What can be done with a panel, for its menu and for ⌘K. */
export function choicesOf({ layout, notices }: Sift, id: string, name: string): Choice[] {
  const place = placeOf(layout.now, id);
  const to = (p: Place) => () => {
    if (p !== place) {
      layout.move(id, name, p);
      notices.say(`${name} now ${id === 'list' ? 'stand' : 'stands'} ${AT[p]} ${SIDES[p]}`);
    }
    follow(id);
  };
  return [
    ...PLACES.map((p) => ({ name: PLACE_NAMES[p], on: p === place, run: to(p) })),
    ...(place && !isCore(id)
      ? [
          {
            name: 'Back to the brief',
            run: () => {
              layout.toBrief(id);
              follow(id);
            },
          },
        ]
      : []),
    ...(isCore(id)
      ? []
      : [
          {
            name: 'Hide',
            run: () => {
              layout.hide(id, name);
              notices.say(`${name} is hidden. ⌘K brings it back.`);
            },
          },
        ]),
    // Under a tab it stands in no side that could fold.
    ...(place && place === placeOf(layout.shown, id)
      ? [{ name: `Fold ${SIDES[place]}`, key: FOLDS[place], run: () => layout.fold(place) }]
      : []),
  ];
}

/** At least as high as the menu, which grows with the text. */
const HIGH = 20;
/** Beside the name of a panel: where it can go. */
export function PanelMenu({ sift, id, name }: { sift: Sift; id: string; name: string }) {
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const open = !!at;
  const key = numberOf(sift.layout.mine, id);
  const choices = [
    ...choicesOf(sift, id, name),
    ...(key ? [{ name: 'Go to it', key, run: () => enter(sift, id) } as Choice] : []),
  ];
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector('button')?.focus();
    const close = () => setAt(null);
    const beside = (e: PointerEvent) => {
      if (!(e.target instanceof Node && button.current?.parentElement?.contains(e.target))) close();
    };
    addEventListener('pointerdown', beside, true);
    addEventListener('resize', close);
    return () => {
      removeEventListener('pointerdown', beside, true);
      removeEventListener('resize', close);
    };
  }, [open]);
  const flip = () => {
    const r = button.current?.getBoundingClientRect();
    if (open || !r) return setAt(null);
    const left = Math.max(8, Math.min(r.right - 220, innerWidth - 228));
    const high = HIGH * parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (r.bottom + high < innerHeight) setAt({ left, top: r.bottom + 4 });
    else if (r.top > high) setAt({ left, bottom: innerHeight - r.top + 4 });
    // Large text in a small window has room on neither side, so there it lies over the button.
    else setAt({ left, top: Math.max(8, innerHeight - high) });
  };
  const press = (e: KeyboardEvent) => {
    if (!open || e.metaKey) return;
    // While it is open, no key may reach the PR behind it.
    e.stopPropagation();
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      setAt(null);
      button.current?.focus();
    } else if (e.key === 'Tab') setAt(null);
    else if (by) {
      e.preventDefault();
      const all = [...(list.current?.querySelectorAll('button') ?? [])];
      const now = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(now + by + all.length) % all.length]?.focus();
    }
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- it only listens to the keys of the buttons in it
    <span className="pmenu" onKeyDown={press}>
      <button
        type="button"
        ref={button}
        className="more"
        aria-label={`Move ${name}`}
        title="Move it"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={flip}
      >
        <MoreIcon />
      </button>
      {at && (
        <div className="pop" role="menu" ref={list} aria-label={`Move ${name}`} style={at}>
          {choices.map((c) => (
            <button
              type="button"
              className="o"
              key={c.name}
              role={c.on === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={c.on}
              onClick={() => {
                setAt(null);
                button.current?.focus();
                c.run();
              }}
            >
              <span className="ck" aria-hidden="true">
                {c.on ? '✓' : ''}
              </span>
              <span className="z">{c.name}</span>
              {c.key && <Key id={c.key} />}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
