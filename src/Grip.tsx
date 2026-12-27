type Props = {
  n: 1 | 2;
  name: string;
  width: number;
  start: number;
  min: number;
  max: number;
  /** The column is on the right of its edge, so it grows to the left. */
  flip?: boolean;
  onWidth(width: number): void;
};

/** The edge between two columns. Drag it, or use ← and → once Tab has reached it. Double-click or Enter puts it back. */
export const Grip = ({ n, name, width, start, min, max, flip, onWidth }: Props) => {
  const way = flip ? -1 : 1;
  const to = (w: number) => onWidth(Math.round(Math.max(min, Math.min(max, w))));
  return (
    <div
      className="grip"
      data-grip={n}
      // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- an edge you can move has a value and takes the focus, which a plain line has not
      role="separator"
      tabIndex={0}
      aria-label={name}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      onDoubleClick={() => onWidth(start)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
        if (e.metaKey || (!by && e.key !== 'Enter')) return;
        // These keys mean something else everywhere else.
        e.preventDefault();
        e.stopPropagation();
        to(by ? width + by * way : start);
      }}
      onPointerDown={(e) => {
        const grip = e.currentTarget;
        const from = e.clientX;
        grip.setPointerCapture(e.pointerId);
        grip.classList.add('on');
        const move = (m: PointerEvent) => to(width + (m.clientX - from) * way);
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
