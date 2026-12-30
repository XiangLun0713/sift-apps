import { type PointerEvent, type ReactNode, useRef, useState } from 'react';
import type { Slice } from './note';
import { Picture } from './Picture';

type Props = {
  of: Slice[];
  start: number;
  label: string;
  /** How much of the width the slice in front gets, in percent. */
  wide: number;
  now?: boolean;
  /** Pressing the slice in front. */
  onGo?(at: number): void;
  /** What stands under it, for the slice in front. */
  children(at: number, set: (at: number) => void): ReactNode;
};
/** One window cut into slices. Each picture stays where it is, and the slice under the pointer gets the room. */
export function Strips({ of, start, label, wide, now, onGo, children }: Props) {
  const [at, set] = useState(start);
  const touched = useRef(false);
  const rest = (100 - wide) / (of.length - 1);
  const left = (i: number) => i * rest + (i > at ? wide - rest : 0);
  // By even parts, so that the slice under a moving pointer never runs away from it.
  const over = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const { left: from, width } = e.currentTarget.getBoundingClientRect();
    set(Math.max(0, Math.min(of.length - 1, Math.floor(((e.clientX - from) / width) * of.length))));
  };
  return (
    <>
      <fieldset
        aria-label={label}
        onPointerMove={over}
        onPointerDown={(e) => (touched.current = e.pointerType === 'touch')}
      >
        <div className="n-strips">
          {of.map(({ name, pic }, i) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-current={i === at}
              style={{ clipPath: `inset(0 ${100 - left(i) - (i === at ? wide : rest)}% 0 ${left(i)}%)` }}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && set(i)}
              // Under a pointer the slice in front is meant, also where the edge of another one shows.
              onClick={() => (touched.current && i !== at ? set(i) : onGo?.(at))}
            >
              <Picture name={pic} alt="" now={now} />
            </button>
          ))}
        </div>
      </fieldset>
      {children(at, set)}
    </>
  );
}
