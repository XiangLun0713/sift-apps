import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { upTo } from './keyed';

/** Holds the room of rows that are on their way. */
export const Ghosts = ({ rows }: { rows: number }) => (
  <div className="ghosts" aria-hidden="true">
    {upTo(rows).map((n) => (
      <i key={n} />
    ))}
  </div>
);

/** Shows the start of something long, and the rest when you ask. */
export function Clamp({
  children,
  lines = 9,
  more = 'Show more',
}: {
  children: ReactNode;
  lines?: number;
  more?: string;
}) {
  const inside = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const e = inside.current;
    if (!e) return;
    // A little over is shown whole, because a button would take as much room.
    const measure = () => setLong(e.offsetHeight > (lines + 3) * 1.45 * parseFloat(getComputedStyle(e).fontSize));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(e);
    return () => watch.disconnect();
  }, [lines]);
  const shut = long && !open;
  return (
    <div className="clip">
      <div className={shut ? 'cut' : ''} style={shut ? { maxHeight: `${lines * 1.45}em` } : undefined}>
        <div ref={inside}>{children}</div>
      </div>
      {long && (
        <button type="button" className="btn sm bare" onClick={() => setOpen(!open)}>
          {open ? 'Show less' : more}
        </button>
      )}
    </div>
  );
}
