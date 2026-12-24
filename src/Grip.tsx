type Props = { n: 1 | 2; width: number; start: number; min: number; max: number; onWidth(width: number): void };

/** The edge between two columns. Double-click puts it back. */
export const Grip = ({ n, width, start, min, max, onWidth }: Props) => (
  <div
    className="grip"
    data-grip={n}
    role="separator"
    aria-orientation="vertical"
    onDoubleClick={() => onWidth(start)}
    onPointerDown={(e) => {
      const grip = e.currentTarget;
      const from = e.clientX;
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('on');
      const move = (m: PointerEvent) => onWidth(Math.round(Math.max(min, Math.min(max, width + m.clientX - from))));
      const end = () => {
        grip.classList.remove('on');
        grip.removeEventListener('pointermove', move);
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', end, { once: true });
    }}
  />
);
