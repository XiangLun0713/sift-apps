import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { Minutes } from './Minutes';
import { type At, type Box, boxWords, commonOf, DAYS, holds, hourName, HOURS, type Week, withMinutes } from './times';

const MOVES: Record<string, At> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const within = (n: number, most: number) => Math.max(-1, Math.min(most, n));
const ALL: Box = { from: [-1, -1], to: [-1, -1] };
/** Where in the table something happened. */
const atOf = (target: EventTarget): At | undefined => {
  const said = target instanceof Element && target.closest<HTMLElement>('[data-at]')?.dataset.at;
  return said ? (said.split(',').map(Number) as unknown as At) : undefined;
};

type Props = { week: Week; onWeek(next: Week): void; tell(m: string): void };
/** Every hour of the week with its own minutes. You pick a box of hours, and one field sets them all. */
export function HourTable({ week, onWeek, tell }: Props) {
  const [box, setBox] = useState<Box>();
  const table = useRef<HTMLTableElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  /** The one place that Tab goes to. */
  const here: At = box?.to ?? [0, 0];
  const go = (at: At) => table.current?.querySelector<HTMLElement>(`[data-at="${at.join()}"]`)?.focus();
  const pick = (to: At, further: boolean) => setBox((old) => ({ from: further && old ? old.from : to, to }));
  const set = (minutes: number) => box && onWeek(withMinutes(week, box, minutes));
  const common = box ? commonOf(week, box) : null;

  const down = (e: PointerEvent) => {
    const at = atOf(e.target);
    if (!at || e.button) return;
    dragging.current = true;
    pick(at, e.shiftKey);
  };
  const over = (e: PointerEvent) => {
    // The button can come up outside the table.
    dragging.current &&= e.buttons === 1;
    const at = atOf(e.target);
    if (at && dragging.current) pick(at, true);
  };
  const press = (e: KeyboardEvent) => {
    if (e.metaKey && e.key === 'a') {
      e.preventDefault();
      return setBox(ALL);
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const move = MOVES[e.key];
    const types = /^\d$/.test(e.key);
    if (!move && !types && e.key !== 'Enter' && e.key !== ' ') return;
    // These keys would go to another PR, or scroll.
    e.stopPropagation();
    if (types || e.key === 'Enter') {
      // A number goes on into the box, because the cursor is there before it is written.
      if (!types) e.preventDefault();
      return field.current?.querySelector('input')?.select();
    }
    e.preventDefault();
    const to: At = move ? [within(here[0] + move[0], 23), within(here[1] + move[1], 6)] : here;
    pick(to, e.shiftKey);
    go(to);
  };
  const place = (hour: number, day: number) => ({
    'data-at': `${hour},${day}`,
    tabIndex: here[0] === hour && here[1] === day ? 0 : -1,
  });
  return (
    <>
      <table
        ref={table}
        className="hours"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- a table is what a grid is made of
        role="grid"
        aria-label="Minutes between checks"
        aria-multiselectable="true"
        onPointerDown={down}
        onPointerOver={over}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={press}
        onFocus={(e) => {
          const at = atOf(e.target);
          if (at && !box) pick(at, false);
        }}
      >
        <thead>
          <tr>
            <th {...place(-1, -1)} scope="col" aria-label="The whole week">
              All
            </th>
            {DAYS.map((name, day) => (
              <th key={name} {...place(-1, day)} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {HOURS.map((hour) => (
            <tr key={hour}>
              <th {...place(hour, -1)} scope="row">
                {hourName(hour)}
              </th>
              {DAYS.map((name, day) => {
                const minutes = week[day]![hour]!;
                return (
                  <td
                    key={name}
                    {...place(hour, day)}

                    aria-selected={!!box && holds(box, hour, day)}
                    aria-label={`${name} ${hourName(hour)}, ${minutes ? `every ${minutes} minutes` : 'off'}`}
                    className={minutes ? '' : 'nocheck'}
                  >
                    {minutes || 'off'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="hourset" ref={field}>
        <output className={box ? '' : 'mid'}>{box ? boxWords(box) : 'Pick hours in the table'}</output>
        <span>
          Every
          <Minutes
            // Another box gets a field of its own, so what you typed stays with the hours it was for.
            key={JSON.stringify(box)}
            name="Minutes for the picked hours"
            value={common || null}
            placeholder={common === 0 ? 'off' : box ? 'mixed' : ''}
            disabled={!box}
            onSave={set}
            tell={tell}
            onEnter={() => go(here)}
          />
          minutes
          <button type="button" className="btn sm" disabled={!box} onClick={() => set(0)}>
            Off
          </button>
        </span>
      </div>
    </>
  );
}
