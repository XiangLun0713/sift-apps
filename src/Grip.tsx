import type { CSSProperties } from 'react';

type Props = {
  place: string;
  /** What it is measured in, when that is a part of the window, and where it is there. */
  area?: string;
  at: CSSProperties;
  name: string;
  size: number;
  /** How large it is on screen. The window can be too small for the size you chose. */
  seen(): number;
  min: number;
  max: number;
  /** What it sizes is on the right of it or below it, so that grows the other way. */
  flip?: boolean;
  /** How many panels grow at once. */
  by?: number;
  onSize(size: number): void;
  onReset(): void;
};

/** The edge of a place. Drag it, or use the arrows once Tab has reached it. Double-click or Enter puts it back. */
export const Grip = ({ place, area, at, name, size, seen, min, max, flip, by = 1, onSize, onReset }: Props) => {
  const way = flip ? -1 : 1;
  const low = place === 'bottom';
  const to = (n: number) => onSize(Math.round(Math.max(min, Math.min(max, n))));
  return (
    <div
      className="grip"
      data-grip={place}
      data-area={area}
      style={at}
      // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- an edge you can move has a value and takes the focus, which a plain line has not
      role="separator"
      tabIndex={0}
      aria-label={name}
      aria-orientation={low ? 'horizontal' : 'vertical'}
      aria-valuenow={size}
      aria-valuemin={min}
      aria-valuemax={max}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const keys: Record<string, number> = low ? { ArrowUp: -16, ArrowDown: 16 } : { ArrowLeft: -16, ArrowRight: 16 };
        const step = keys[e.key];
        if (e.metaKey || (!step && e.key !== 'Enter')) return;
        // These keys mean something else everywhere else.
        e.preventDefault();
        e.stopPropagation();
        if (step) to(seen() + step * way);
        else onReset();
      }}
      onPointerDown={(e) => {
        const grip = e.currentTarget;
        const from = low ? e.clientY : e.clientX;
        const now = seen();
        // Or the drag would also select the text it goes past.
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        grip.classList.add('on');
        const move = (m: PointerEvent) => to(now + (((low ? m.clientY : m.clientX) - from) * way) / by);
        const end = () => {
          grip.classList.remove('on');
          grip.removeEventListener('pointermove', move);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('lostpointercapture', end, { once: true });
      }}
    />
  );
};
