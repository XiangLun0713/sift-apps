import { Cells, legsOf } from './Cells';
import { ClassicArt } from './ClassicArt';
import type { Design } from './design';
import { type Drawn, LEGS, type Look } from './look';
import { Part } from './Part';
import { PetParts } from './PetParts';

const HEART = 'M0 4C-9-2-5-9 0-5C5-9 9-2 0 4Z';
const STAR = 'M0-6L1.8-1.9L6-1.6L2.8 1.3L3.8 5.6L0 3.2L-3.8 5.6L-2.8 1.3L-6-1.6L-1.8-1.9Z';
/** Three of the same around its head. `middle` is the point they grow from. */
const Around = ({
  name,
  d,
  fill,
  middle,
  at,
}: {
  name: string;
  d: string;
  fill: string;
  middle: number;
  at: Spot[];
}) => (
  <span className={name}>
    {at.map(([x, y, size]) => (
      <span
        key={x}
        style={{
          transformOrigin: '0 0',
          transform: `translate(${(x / 96) * 100}%, ${(y / 76) * 100}%) scale(${size})`,
        }}
      >
        <Part className="floats" around={[0, middle]} fill={fill}>
          <path d={d} />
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
const Above = () => (
  <span className="above">
    <span className="zz">
      {['M78 14h6l-6 7h6', 'M86 0h8l-8 9h8', 'M97-16h10l-10 11h10'].map((d) => (
        <Part key={d} fill="none" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <path d={d} />
        </Part>
      ))}
    </span>
    <Around name="hearts" d={HEART} fill="#ff5f7e" middle={-1.09} at={HEARTS} />
    <Around name="stars" d={STAR} fill="#f9cf4f" middle={-0.2} at={STARS} />
  </span>
);

const FromCells = ({ look: { cells } }: { look: Drawn }) => (
  <span className="all cells">
    {legsOf(cells).map(([from, to], i) => (
      <Part
        key={from}
        className={`leg ${i % 2 ? 'b' : 'a'}`}
        around={[(from + to + 1) * 2, LEGS * 4 + 3]}
        shapeRendering="crispEdges"
      >
        <Cells cells={cells} has={(x, y) => y >= LEGS && x >= from && x <= to} />
      </Part>
    ))}
    <Part shapeRendering="crispEdges">
      <Cells cells={cells} has={(_, y) => y < LEGS} />
    </Part>
  </span>
);

const NewArt = ({ look }: { look: Look }) => (
  <span className="petart">
    {look.kind === 'drawn' ? <FromCells look={look} /> : <PetParts look={look} />}
    <Above />
  </span>
);

/** A pet, looking right. How it moves is up to the `data-does` of what it stands in. */
export const PetArt = ({ look, design }: { look: Look; design: Design }) =>
  design === 'new' ? <NewArt look={look} /> : <ClassicArt look={look} />;
