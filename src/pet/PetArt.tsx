import { Cells, legsOf } from './Cells';
import { ClassicArt } from './ClassicArt';
import type { Design } from './design';
import { type Drawn, LEGS, type Look } from './look';
import { PetParts } from './PetParts';

const HEART = 'M0 4C-9-2-5-9 0-5C5-9 9-2 0 4Z';
const STAR = 'M0-6L1.8-1.9L6-1.6L2.8 1.3L3.8 5.6L0 3.2L-3.8 5.6L-2.8 1.3L-6-1.6L-1.8-1.9Z';
/** What floats above it. It never turns round with the pet, or a z would be back to front. */
const Above = () => (
  <g className="above">
    <g className="zz" fill="none" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M78 14h6l-6 7h6" />
      <path d="M86 0h8l-8 9h8" />
      <path d="M97-16h10l-10 11h10" />
    </g>
    <g className="hearts" fill="#ff5f7e">
      {[12, 48, 86].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i === 1 ? -4 : 6}) scale(${i === 1 ? 1.25 : 1})`}>
          <path d={HEART} />
        </g>
      ))}
    </g>
    <g className="stars" fill="#f9cf4f">
      {[20, 50, 80].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i === 1 ? -7 : 1})`}>
          <path d={STAR} />
        </g>
      ))}
    </g>
  </g>
);

const FromCells = ({ look: { cells } }: { look: Drawn }) => (
  <g className="all cells" shapeRendering="crispEdges">
    {legsOf(cells).map(([from, to], i) => (
      <g key={from} className={`leg ${i % 2 ? 'b' : 'a'}`}>
        <Cells cells={cells} has={(x, y) => y >= LEGS && x >= from && x <= to} />
      </g>
    ))}
    <g className="dbody">
      <Cells cells={cells} has={(_, y) => y < LEGS} />
    </g>
  </g>
);

const NewArt = ({ look }: { look: Look }) => (
  <svg viewBox="0 0 96 76" aria-hidden="true">
    {look.kind === 'drawn' ? <FromCells look={look} /> : <PetParts look={look} />}
    <Above />
  </svg>
);

/** A pet, looking right. How it moves is up to the `data-does` of what it stands in. */
export const PetArt = ({ look, design }: { look: Look; design: Design }) =>
  design === 'new' ? <NewArt look={look} /> : <ClassicArt look={look} />;
