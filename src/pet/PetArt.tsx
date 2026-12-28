import type { CSSProperties, ReactNode, SVGProps } from 'react';
import { type Built, type Drawn, HIGH, type Ink, INKS, LEGS, type Look, WIDE } from './look';

const LINE = '#17171a';
const DARKER = `color-mix(in srgb,var(--pet) 72%,${LINE})`;
const RED = '#d9503f';

/**
 * A part that moves by itself, around a point of the picture. Each stands in a box of its own, because WebKit moves a
 * box without any work for Sift. A part inside a picture, or a picture itself, it works out again for every step.
 */
const Part = ({
  className,
  around: [x, y] = [48, 38],
  ...rest
}: { around?: [x: number, y: number] } & SVGProps<SVGSVGElement>) => (
  <span className={className} style={{ transformOrigin: `${(x / 96) * 100}% ${(y / 76) * 100}%` }}>
    <svg viewBox="0 0 96 76" aria-hidden="true" {...rest} />
  </span>
);
const LINES = {
  stroke: LINE,
  strokeWidth: 3,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
  fill: 'var(--pet)',
} as const;

const Asleep = () => (
  <Part className="zz">
    <path d="M88 4h7l-7 8h7" fill="none" strokeWidth="2.2" />
  </Part>
);

const TAILS: Record<Built['tail'], ReactNode> = {
  curl: <Tail d="M20 46C6 46 4 32 9 24" outer={10} inner={5} />,
  fluffy: <Tail d="M20 46C8 46 6 36 9 28" outer={19} inner={14} />,
  long: <Tail d="M20 44L4 30" outer={9} inner={4.5} />,
  stub: <circle cx="16" cy="42" r="6.5" fill="var(--pet)" />,
  none: null,
};
function Tail({ d, outer, inner }: { d: string; outer: number; inner: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={LINE} strokeWidth={outer} />
      <path d={d} fill="none" stroke="var(--pet)" strokeWidth={inner} />
    </>
  );
}

const EARS: Record<Built['ears'], ReactNode> = {
  cat: <path d="M49 26l3-22 14 11zM89 26L86 4 72 15z" />,
  round: (
    <>
      <circle cx="54" cy="13" r="7.5" />
      <circle cx="84" cy="13" r="7.5" />
    </>
  ),
  long: (
    <>
      <ellipse cx="59" cy="4" rx="5.5" ry="14" />
      <ellipse cx="78" cy="4" rx="5.5" ry="14" />
      <path d="M59-3v10M78-3v10" stroke="var(--mark)" />
    </>
  ),
  antenna: (
    <>
      <path d="M69 14V3" fill="none" />
      <circle cx="69" cy="1" r="4" fill="var(--mark)" />
    </>
  ),
  floppy: null,
  none: null,
};
/** These hang over the face, so they are drawn after it. */
const FLOPPY = (
  <g fill={DARKER}>
    <rect x="43" y="13" width="11" height="25" rx="5.5" />
    <rect x="84" y="13" width="11" height="25" rx="5.5" />
  </g>
);

const TRUNKS: Partial<Record<Built['coat'], ReactNode>> = {
  stripes: <path d="M29 37v9M37 37v12M45 37v9" fill="none" stroke="var(--mark)" strokeWidth="4" />,
  patch: <ellipse cx="34" cy="43" rx="10" ry="6.5" fill="var(--mark)" stroke="none" />,
  belly: <rect x="25" y="50" width="26" height="9" rx="4.5" fill="var(--mark)" stroke="none" />,
};
const FACES: Partial<Record<Built['coat'], ReactNode>> = {
  stripes: <path d="M63 16v5M69 16v7M75 16v5" fill="none" stroke="var(--mark)" strokeWidth="3.5" />,
  patch: <circle cx="79" cy="27" r="8.5" fill="var(--mark)" stroke="none" />,
  belly: <ellipse cx="70.5" cy="39" rx="12" ry="7" fill="var(--mark)" stroke="none" />,
};

const EYES: Record<Built['eyes'], ReactNode> = {
  dot: (
    <>
      <ellipse cx="62" cy="28" rx="3.4" ry="4.2" />
      <ellipse cx="79" cy="28" rx="3.4" ry="4.2" />
    </>
  ),
  big: (
    <>
      <circle cx="61" cy="28" r="6" />
      <circle cx="80" cy="28" r="6" />
      <circle cx="63" cy="26" r="2.2" fill="#fff" />
      <circle cx="82" cy="26" r="2.2" fill="#fff" />
    </>
  ),
  one: (
    <>
      <circle cx="70.5" cy="26" r="8" fill="#fff" stroke={LINE} strokeWidth="2.5" />
      <circle cx="72" cy="26" r="3.8" />
    </>
  ),
  happy: <path d="M57.5 30q4.5-7 9 0M74.5 30q4.5-7 9 0" fill="none" stroke={LINE} strokeWidth="3" />,
  sleepy: <path d="M57.5 27h9a4.5 4.5 0 0 1-9 0zM74.5 27h9a4.5 4.5 0 0 1-9 0z" stroke={LINE} strokeWidth="1.5" />,
};

const WEAR: Record<Built['wear'], ReactNode> = {
  glasses: (
    <g fill="#ffffff55" strokeWidth="2.5">
      <circle cx="61" cy="28" r="7.5" />
      <circle cx="80" cy="28" r="7.5" />
      <path d="M68.5 27h4" />
    </g>
  ),
  scarf: <path d="M52 47h36v7q-18 5-36 0zM54 53l-3 13h9l2-12z" fill={RED} />,
  phones: (
    <>
      <path d="M49 27C49 3 91 3 91 27" fill="none" strokeWidth="4" />
      <rect x="44" y="22" width="9" height="14" rx="4" fill={RED} />
      <rect x="87" y="22" width="9" height="14" rx="4" fill={RED} />
    </>
  ),
  hat: (
    <>
      <path d="M59 13L69-8l11 21z" fill="#5b9bd8" />
      <circle cx="69" cy="-8" r="3.5" fill="#f4c84a" />
    </>
  ),
  none: null,
};

const Leg = ({ side, x, y, sock, fill }: { side: 'a' | 'b'; x: number; y: number; sock: boolean; fill?: string }) => (
  <Part className={`leg ${side}`} around={[x + 5, y]} {...LINES} {...(fill && { fill })}>
    <rect x={x} y={y} width="10" height="21" rx="4" />
    {sock && <path fill="var(--mark)" stroke="none" d={`M${x + 1.5} ${y + 12}h7v5q0 2.5-2.5 2.5h-2q-2.5 0-2.5-2.5z`} />}
  </Part>
);

function FromParts({ look }: { look: Built }) {
  const sock = look.coat === 'socks';
  return (
    <span className="petart" style={{ '--pet': look.body, '--mark': look.mark } as CSSProperties}>
      <span className="all">
        {TAILS[look.tail] && (
          <Part className="tail" around={[20, 46]} {...LINES}>
            {TAILS[look.tail]}
          </Part>
        )}
        <Leg side="a" x={27} y={52} sock={sock} fill={DARKER} />
        <Leg side="b" x={57} y={52} sock={sock} fill={DARKER} />
        <Part className="trunk" around={[45, 62]} {...LINES}>
          <rect x="17" y="34" width="56" height="28" rx="13" />
          {TRUNKS[look.coat]}
        </Part>
        <Leg side="b" x={20} y={53} sock={sock} />
        <Leg side="a" x={49} y={53} sock={sock} />
        <span className="head">
          <Part {...LINES}>
            {EARS[look.ears]}
            <rect x="48" y="12" width="42" height="38" rx="9" />
            {FACES[look.coat]}
            {look.ears === 'floppy' && FLOPPY}
          </Part>
          <Part className="open" around={[70, 28]} {...LINES} fill={LINE} stroke="none">
            {EYES[look.eyes]}
          </Part>
          <Part {...LINES}>
            <path className="shut" d="M58 29q4 3 8 0M75 29q4 3 8 0" fill="none" strokeWidth="2.5" />
            <path d="M66 37q4.5 4 9 0" fill="none" strokeWidth="2.5" />
            {WEAR[look.wear]}
          </Part>
        </span>
        <Part className="paw" around={[74, 58]} {...LINES}>
          <rect x="69" y="40" width="10" height="20" rx="4" />
        </Part>
      </span>
      <Asleep />
    </span>
  );
}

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
  <span className="petart cells">
    <span className="all">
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
      <Part className="dbody" around={[0, 0]} shapeRendering="crispEdges">
        <Cells cells={cells} has={(_, y) => y < LEGS} />
      </Part>
    </span>
    <Asleep />
  </span>
);

/** A pet, looking right. How it moves is up to the `data-does` of what it stands in. */
export const PetArt = ({ look }: { look: Look }) =>
  look.kind === 'drawn' ? <FromCells look={look} /> : <FromParts look={look} />;
