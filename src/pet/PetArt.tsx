import type { CSSProperties, ReactNode } from 'react';
import { Brushes, Drawing } from './brush';
import { Cells, legsOf, outlineOf } from './Cells';
import { ClassicArt } from './ClassicArt';
import type { Style } from './design';
import type { Sign } from './jobs';
import { type Drawn, LEGS, type Look } from './look';
import { Part } from './Part';
import { PetParts } from './PetParts';
import { PixelCells, PixelParts, Pixels } from './PixelArt';
import { SignArt } from './SignArt';
import { HEART as PIXEL_HEART, STAR as PIXEL_STAR } from './sprites';

const HEART = 'M0 4C-9-2-5-9 0-5C5-9 9-2 0 4Z';
const STAR = 'M0-6L1.8-1.9L6-1.6L2.8 1.3L3.8 5.6L0 3.2L-3.8 5.6L-2.8 1.3L-6-1.6L-1.8-1.9Z';
/** Three of the same around its head. `middle` is the point they grow from. */
const Around = ({ name, middle, at, children }: { name: string; middle: number; at: Spot[]; children: ReactNode }) => (
  <span className={name}>
    {at.map(([x, y, size]) => (
      <span
        key={x}
        style={{
          transformOrigin: '0 0',
          transform: `translate(${(x / 96) * 100}%, ${(y / 76) * 100}%) scale(${size})`,
        }}
      >
        <Part className="floats" around={[0, middle]}>
          {children}
        </Part>
      </span>
    ))}
  </span>
);
type Spot = [x: number, y: number, size: number];
const HEARTS: Spot[] = [
  [12, 6, 1],
  [48, -4, 1.25],
  [86, 6, 1],
];
const STARS: Spot[] = [
  [20, 1, 1],
  [50, -7, 1],
  [80, 1, 1],
];
/** What floats above it. It never turns round with the pet, or a z would be back to front. */
const Above = ({ pixels }: { pixels: boolean }) => (
  <span className="above">
    <span className="zz">
      {['M78 14h6l-6 7h6', 'M86 0h8l-8 9h8', 'M97-16h10l-10 11h10'].map((d) => (
        <Part key={d} fill="none" strokeWidth="3" {...(pixels ? SQUARE : ROUND)}>
          <path d={d} />
        </Part>
      ))}
    </span>
    <Around name="hearts" middle={-1.09} at={HEARTS}>
      {pixels ? <Pixels of={PIXEL_HEART} /> : <path d={HEART} fill="#ff5f7e" />}
    </Around>
    <Around name="stars" middle={-0.2} at={STARS}>
      {pixels ? <Pixels of={PIXEL_STAR} /> : <path d={STAR} fill="#f9cf4f" />}
    </Around>
  </span>
);
const ROUND = { strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const SQUARE = { strokeLinejoin: 'bevel', shapeRendering: 'crispEdges' } as const;

const FromCells = ({ look: { cells } }: { look: Drawn }) => (
  <span className="all cells">
    {legsOf(cells).map(([from, to], i) => (
      <Piece
        key={from}
        cells={cells}
        className={`leg ${i % 2 ? 'b' : 'a'}`}
        around={[(from + to + 1) * 2, LEGS * 4 + 3]}
        has={(x, y) => y >= LEGS && x >= from && x <= to}
      />
    ))}
    <Piece cells={cells} has={(_, y) => y < LEGS} />
  </span>
);
type PieceProps = {
  cells: string;
  className?: string;
  around?: [x: number, y: number];
  has(x: number, y: number): boolean;
};
const Piece = ({ cells, has, ...part }: PieceProps) => (
  <Part {...part} shapeRendering="crispEdges">
    <Drawing all={outlineOf(cells, has)}>
      <Cells cells={cells} has={has} />
    </Drawing>
  </Part>
);

const coloursOf = (look: Look, ink: boolean) => {
  if (look.kind === 'drawn') return { '--dark': '#5b2a4c' };
  // A pen leaves some of the paper to be seen.
  const on = (colour: string) => (ink ? `color-mix(in srgb,${colour} 72%,#fffaf0)` : colour);
  return {
    '--pet': on(look.body),
    '--mark': on(look.mark),
    '--shade': `color-mix(in srgb,var(--pet) ${ink ? 88 : 82}%,#5b2a4c)`,
    '--dark': 'color-mix(in srgb,var(--pet) 48%,#3f1f3d)',
  };
};
/** `sign` is what a pet with a job holds up. */
type Props = { look: Look; style: Style; sign?: Sign | null };
/** A pet, looking right. How it moves is up to the `data-does` of what it stands in. */
export function PetArt({ look, style, sign }: Props) {
  if (!sign) return <Art look={look} style={style} />;
  return (
    <span className="withsign">
      <Art look={look} style={style} />
      <SignArt sign={sign} />
    </span>
  );
}
function Art({ look, style }: Omit<Props, 'sign'>) {
  if (style === 'classic') return <ClassicArt look={look} />;
  const pixels = style === 'pixels';
  const art = pixels ? (
    look.kind === 'drawn' ? (
      <PixelCells look={look} />
    ) : (
      <PixelParts look={look} />
    )
  ) : (
    <Brushes style={style}>{look.kind === 'drawn' ? <FromCells look={look} /> : <PetParts look={look} />}</Brushes>
  );
  return (
    <span className="petart" style={coloursOf(look, style === 'ink') as CSSProperties}>
      {art}
      <Above pixels={pixels} />
    </span>
  );
}
