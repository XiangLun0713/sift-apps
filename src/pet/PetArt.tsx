import { type Drawn, HIGH, type Ink, INKS, LEGS, type Look, WIDE } from './look';
import { PetParts } from './PetParts';

const HEART = 'M0 4C-9-2-5-9 0-5C5-9 9-2 0 4Z';
const STAR = 'M0-6L1.8-1.9L6-1.6L2.8 1.3L3.8 5.6L0 3.2L-3.8 5.6L-2.8 1.3L-6-1.6L-1.8-1.9Z';
/** What floats above it. It never turns round with the pet, or a z would be back to front. */
const Above = () => (
  <g className="above">
    <g className="zz" fill="none" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M78 4h8l-8 9h8" />
      <path d="M90-10h6l-6 7h6" />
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

const at = (cells: string, x: number, y: number) => cells[y * WIDE + x]!;
/** One path for each colour, with cells beside each other as one block. */
export function Cells({ cells, has }: { cells: string; has(x: number, y: number): boolean }) {
  const paths = new Map<Ink, string>();
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) {
      const ink = at(cells, x, y);
      if (ink === '.' || !has(x, y)) continue;
      let w = 1;
      while (x + w < WIDE && at(cells, x + w, y) === ink && has(x + w, y)) w++;
      paths.set(ink as Ink, `${paths.get(ink as Ink) ?? ''}M${x * 4} ${y * 4 + 3}h${w * 4}v4h-${w * 4}z`);
      x += w - 1;
    }
  return [...paths].map(([ink, d]) => <path key={ink} fill={INKS[ink].colour} d={d} />);
}

/** Columns with something in the rows of the legs. Those beside each other are one leg. */
function legsOf(cells: string): [from: number, to: number][] {
  const legs: [number, number][] = [];
  for (let x = 0; x < WIDE; x++) {
    let filled = false;
    for (let y = LEGS; y < HIGH; y++) filled ||= at(cells, x, y) !== '.';
    if (!filled) continue;
    const last = legs.at(-1);
    if (last?.[1] === x - 1) last[1] = x;
    else legs.push([x, x]);
  }
  return legs;
}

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

/** A pet, looking right. How it moves is up to the `data-does` of what it stands in. */
export const PetArt = ({ look }: { look: Look }) => (
  <svg viewBox="0 0 96 76" aria-hidden="true">
    {look.kind === 'drawn' ? <FromCells look={look} /> : <PetParts look={look} />}
    <Above />
  </svg>
);
