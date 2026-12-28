import { type ReactNode, useMemo } from 'react';
import { Cells, legsOf } from './Cells';
import { type Built, type Drawn, LEGS } from './look';
import { Part } from './Part';
import { PAINTS, paths, type Sheet } from './pixels';
import { BUBBLE, spritesOf, YAWN } from './sprites';

const CRISP = { shapeRendering: 'crispEdges' } as const;
export const Pixels = ({ of }: { of: Sheet | null }) =>
  of && paths(of).map(([paint, d]) => <path key={paint} fill={PAINTS[paint]} d={d} />);
type LayerProps = { name?: string; around?: [number, number]; children: ReactNode };
const Layer = ({ name, around, children }: LayerProps) => (
  <Part className={name} around={around} {...CRISP}>
    {children}
  </Part>
);

/** A pet made of parts, in pixels. Its parts have names of their own, because they move by whole pixels and never turn. */
export function PixelParts({ look }: { look: Built }) {
  const s = useMemo(() => spritesOf(look), [look]);
  const [legA, legB] = s.legs;
  const [armA, armB] = s.arms;
  const ears = s.ears?.map((ear, i) => (
    // eslint-disable-next-line react/no-array-index-key -- the near one and the far one
    <Layer key={i} name={`px-ear ${i ? 'far' : 'near'}`}>
      <Pixels of={ear} />
    </Layer>
  ));
  return (
    <span className="px-all">
      <Layer name="px-tail">
        <Pixels of={s.tail} />
      </Layer>
      <Layer name="px-leg a">
        <Pixels of={legA} />
      </Layer>
      <Layer name="px-leg b">
        <Pixels of={legB} />
      </Layer>
      <Layer name="px-trunk">
        <Pixels of={s.trunk} />
      </Layer>
      <Layer name="px-arm a">
        <Pixels of={armA} />
      </Layer>
      <Layer name="px-arm b">
        <Pixels of={armB} />
      </Layer>
      {s.neck && (
        <Layer name="px-neck">
          <Pixels of={s.neck} />
        </Layer>
      )}
      <span className="px-head">
        {look.ears !== 'floppy' && ears}
        <Layer>
          <Pixels of={s.head} />
          <Pixels of={s.cheeks} />
        </Layer>
        {look.ears === 'floppy' && ears}
        <span className="px-face">
          <Layer name="open" around={[52, 30]}>
            <Pixels of={s.open} />
          </Layer>
          <Layer>
            {[...s.eyes, ...s.mouths].map(([name, of]) => (
              <g key={name} className={name}>
                <Pixels of={of} />
              </g>
            ))}
            <Pixels of={s.nose} />
          </Layer>
          <Layer name="yawn" around={[54, 45]}>
            <Pixels of={YAWN} />
          </Layer>
          <Layer name="bubble" around={[57, 45]}>
            <Pixels of={BUBBLE} />
          </Layer>
        </span>
        {s.worn && (
          <Layer>
            <Pixels of={s.worn} />
          </Layer>
        )}
      </span>
      <Layer name="px-paw">
        <Pixels of={s.paw} />
      </Layer>
    </span>
  );
}

/** One that someone drew. It is in pixels already. */
export const PixelCells = ({ look: { cells } }: { look: Drawn }) => (
  <span className="px-all">
    {legsOf(cells).map(([from, to], i) => (
      <Layer key={from} name={`px-leg ${i % 2 ? 'b' : 'a'}`}>
        <Cells cells={cells} has={(x, y) => y >= LEGS && x >= from && x <= to} />
      </Layer>
    ))}
    <Layer name="px-drawn">
      <Cells cells={cells} has={(_, y) => y < LEGS} />
    </Layer>
  </span>
);
