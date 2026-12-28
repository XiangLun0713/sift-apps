import type { CSSProperties, ReactNode } from 'react';
import type { Built } from './look';
import { Part } from './Part';

const INK = '#2b2230';
const SHADE = 'var(--shade)';
const MARK = 'var(--mark)';
const RED = '#e8574a';
/** Every pet shows on every wallpaper, also a pale one on a pale ground. */
const EDGE = { stroke: SHADE, strokeWidth: 2 };
const BLUSH = 'color-mix(in srgb,#ff5f7e 45%,var(--pet))';

/** Every part is drawn with these, or says otherwise. */
const ROUND = { strokeLinejoin: 'round', strokeLinecap: 'round', fill: 'var(--pet)' } as const;

type EarProps = { hangs?: boolean; around: [x: number, y: number]; children: ReactNode };
const Ear = ({ side, hangs, around, children }: EarProps & { side: 'near' | 'far' }) => (
  <Part className={`ear ${side}${hangs ? ' hangs' : ''}`} around={around} {...ROUND} {...(hangs ? {} : EDGE)}>
    {children}
  </Part>
);
/** Both sides of a head whose middle is at 50. The one further away comes from turning the first round. */
const Pair = (ear: EarProps) => (
  <>
    <Ear side="near" {...ear} />
    <span className="mirror">
      <Ear side="far" {...ear} />
    </span>
  </>
);

/** A tail as one thick line, with an edge in the darker tone. */
const Rope = ({ d, width }: { d: string; width: number }) => (
  <g fill="none">
    <path d={d} strokeWidth={width + 2} />
    <path d={d} stroke="var(--pet)" strokeWidth={width} />
  </g>
);
const TAILS: Record<Built['tail'], ReactNode> = {
  curl: <Rope d="M38 66C16 72 1 62 4 48C6 38 16 40 14 49" width={8.5} />,
  fluffy: (
    <>
      <path d="M38 71C16 76 0 62 3 43C5 32 17 33 19 43C21 52 29 56 38 57Z" />
      <path d="M3 45C4 31 17 32 19 43C14 48 8 49 3 45Z" fill={MARK} />
    </>
  ),
  long: <Rope d="M38 66C26 66 14 58 9 46" width={7.5} />,
  stub: <circle cx="28" cy="63" r="7.5" />,
  none: null,
};

/** These stand up behind the head. */
const EARS: Record<Built['ears'], ReactNode> = {
  cat: (
    <Pair around={[32.1, 28]}>
      <path d="M20 28C17 14 18 2 22-3C24-6 28-6 31-3C37 2 42 7 46 13Z" />
      <path d="M25 19C23 11 24 5 26 2C31 5 34 9 37 13Z" fill={MARK} stroke="none" />
    </Pair>
  ),
  round: (
    <Pair around={[27, 21.5]}>
      <circle cx="27" cy="11" r="10.5" />
      <circle cx="27.5" cy="12" r="5.5" fill={MARK} stroke="none" />
    </Pair>
  ),
  long: (
    <Pair around={[34, 17.1]}>
      <ellipse cx="36" cy="-3" rx="7.5" ry="19" transform="rotate(-9 36 10)" />
      <ellipse cx="36" cy="-1" rx="3.6" ry="13" transform="rotate(-9 36 10)" fill={MARK} stroke="none" />
    </Pair>
  ),
  antenna: (
    <>
      <Ear side="near" around={[50.2, 11]}>
        <rect x="48" y="-6" width="4.5" height="17" rx="2" fill={SHADE} />
        <circle cx="50.2" cy="-8" r="6" fill={MARK} />
      </Ear>
      <Part {...ROUND} {...EDGE}>
        <rect x="12" y="25" width="10" height="15" rx="4" fill={SHADE} />
        <rect x="78" y="25" width="10" height="15" rx="4" fill={SHADE} />
      </Part>
    </>
  ),
  floppy: null,
  none: null,
};
/** These hang over the face. */
const FLOPPY = (
  <Pair hangs around={[30.6, 9]}>
    <path d="M33 9C20 9 10 20 9 34C8 46 21 48 23 37C24 28 28 20 36 14Z" fill={SHADE} />
  </Pair>
);

const TUMMIES: Partial<Record<Built['coat'], ReactNode>> = {
  stripes: <path d="M33 57h7M33 64h6M67 57h-7M67 64h-6" fill="none" stroke={MARK} strokeWidth="3.6" />,
  patch: <ellipse cx="39" cy="63" rx="6.5" ry="6" fill={MARK} />,
  belly: <ellipse cx="51" cy="63" rx="10.5" ry="8.5" fill={MARK} />,
};
const FACES: Partial<Record<Built['coat'], ReactNode>> = {
  stripes: <path d="M42 12v5M51 11v9M60 12v5" fill="none" stroke={MARK} strokeWidth="4.4" />,
  patch: <ellipse cx="66" cy="30" rx="12" ry="13" fill={MARK} />,
  belly: <ellipse cx="53" cy="43" rx="15" ry="8.5" fill={MARK} />,
};

const EYES: Record<Built['eyes'], ReactNode> = {
  dot: (
    <g className="look">
      <ellipse cx="39" cy="32" rx="5.2" ry="6.4" />
      <ellipse cx="67" cy="32" rx="4.8" ry="6" />
      <g fill="#fff">
        <circle cx="37.6" cy="29.4" r="2.1" />
        <circle cx="65.7" cy="29.5" r="1.9" />
      </g>
    </g>
  ),
  big: (
    <>
      <g fill="#fff">
        <ellipse cx="38.5" cy="31" rx="9" ry="10" />
        <ellipse cx="67" cy="31" rx="8.2" ry="9.4" />
      </g>
      <g className="look">
        <ellipse cx="39.5" cy="32" rx="6.4" ry="7.6" />
        <ellipse cx="67.6" cy="32" rx="5.9" ry="7.1" />
        <g fill="#fff">
          <circle cx="37.3" cy="28.8" r="2.6" />
          <circle cx="65.6" cy="29" r="2.4" />
          <circle cx="41.6" cy="35.6" r="1.3" />
          <circle cx="69.6" cy="35.4" r="1.2" />
        </g>
      </g>
    </>
  ),
  one: (
    <>
      <circle cx="53" cy="27" r="12.5" fill="#fff" />
      <g className="look">
        <circle cx="54" cy="28" r="8" />
        <g fill="#fff">
          <circle cx="51" cy="24.6" r="2.9" />
          <circle cx="57" cy="31.6" r="1.4" />
        </g>
      </g>
    </>
  ),
  happy: <path d="M33 34q6-9 12 0M61.5 34q5.5-9 11 0" fill="none" stroke={INK} strokeWidth="3.4" />,
  sleepy: (
    <>
      <g className="look">
        <path d="M33.4 31h11.6a5.8 6.6 0 0 1-11.6 0zM61.7 31h10.8a5.4 6.4 0 0 1-10.8 0z" />
        <g fill="#fff">
          <circle cx="37.4" cy="33" r="1.5" />
          <circle cx="65.5" cy="33" r="1.4" />
        </g>
      </g>
      <path d="M31.5 33.6q5-4.6 14.5-3.2M60.5 30.4q8.5-1.4 13 3.2" fill="none" stroke={INK} strokeWidth="2.8" />
    </>
  ),
};

/** The height at which each kind closes when it blinks. */
const BLINKS: Record<Built['eyes'], number> = { dot: 32, big: 31, one: 27, happy: 31.75, sleepy: 33.8 };

const NECK: Partial<Record<Built['wear'], ReactNode>> = {
  scarf: (
    <>
      <rect x="33" y="53" width="10" height="18" rx="4.5" fill="#bf3d35" transform="rotate(8 38 53)" />
      <rect x="28" y="49.5" width="45" height="10" rx="5" fill={RED} />
    </>
  ),
};
const WORN: Partial<Record<Built['wear'], ReactNode>> = {
  glasses: (
    <g fill="#ffffff40" stroke={INK} strokeWidth="2.8">
      <circle cx="39" cy="32" r="11" />
      <circle cx="67" cy="32" r="10.4" />
      <path d="M50 31q3-2.6 6.6 0" fill="none" />
    </g>
  ),
  phones: (
    <>
      <path d="M17 31C16-4 84-4 83 31" fill="none" stroke={INK} strokeWidth="4.6" />
      <rect x="10" y="22" width="12" height="20" rx="6" fill={RED} />
      <rect x="78" y="22" width="12" height="20" rx="6" fill={RED} />
    </>
  ),
  hat: (
    <g transform="rotate(7 52 12)">
      <path d="M38 11L49-12Q51.5-16 54-12L65 11Q51.5 16 38 11Z" fill="#5b9bd8" />
      <path d="M43.6 0L59 5.4L61.4 9.4L41.4 4.4Z" fill="#fff" />
      <circle cx="51.5" cy="-14" r="5" fill="#f9cf4f" />
    </g>
  ),
};

const HEAD = 'M50 7C71 7 84 18 84 34C84 48 71 55 50 55C29 55 16 48 16 34C16 18 29 7 50 7Z';
const LIT = 'M52 8.2C71 8.2 82.8 19 82.8 33C82.8 45 71 51 53 51C33 51 20 44 20 31C20 17.6 32 8.2 52 8.2Z';

/** Its eyes when they are not open. One eye makes one line. */
const TWO = {
  shut: 'M33 32q6 6 12 0M61.5 32q5.5 6 11 0',
  joy: 'M33 34q6-9 12 0M61.5 34q5.5-9 11 0',
  daze: 'M35 26.5l8.5 5l-8.5 5M71 26.5l-8.5 5l8.5 5',
};
const ONE = { shut: 'M43 28q10 9 20 0', joy: 'M43 32q10-13 20 0', daze: 'M46 20l14 7l-14 7' };
const MOUTHS = (
  <>
    <path className="smile" fill="none" stroke={INK} strokeWidth="2.4" d="M48 43q2.7 3.6 5.4 0q2.7 3.6 5.4 0" />
    <g className="ah">
      <path d="M46.8 42.5h13.2q0 8.5-6.6 8.5t-6.6-8.5z" fill={INK} />
      <ellipse cx="53.4" cy="48.6" rx="3.6" ry="2.2" fill="#ff7f8f" />
    </g>
    <ellipse className="oh" cx="53.4" cy="45.6" rx="2.7" ry="3.1" fill={INK} />
  </>
);

export function PetParts({ look }: { look: Built }) {
  const paws = look.coat === 'socks' ? MARK : SHADE;
  const colours = {
    '--pet': look.body,
    '--mark': look.mark,
    '--shade': 'color-mix(in srgb,var(--pet) 82%,#5b2a4c)',
  };
  const limb = { ...ROUND, ...EDGE, fill: paws };
  return (
    <span className="all" style={colours as CSSProperties}>
      <Part className="tail" around={[36, 65]} {...ROUND} {...EDGE}>
        {TAILS[look.tail]}
      </Part>
      <Part className="leg a" around={[41.5, 65]} {...limb}>
        <rect x="34" y="65" width="15" height="10" rx="5" />
      </Part>
      <Part className="leg b" around={[61.5, 65]} {...limb}>
        <rect x="54" y="65" width="15" height="10" rx="5" />
      </Part>
      <Part className="trunk" around={[51, 72]} {...ROUND}>
        <rect x="32" y="42" width="39" height="30" rx="14" {...EDGE} />
        {TUMMIES[look.coat]}
        <ellipse cx="51" cy="53" rx="17" ry="4.5" fill={SHADE} />
      </Part>
      <Part className="arm a" around={[31, 51]} {...limb}>
        <rect x="26" y="51" width="10" height="15" rx="5" />
      </Part>
      <Part className="arm b" around={[72, 51]} {...limb}>
        <rect x="67" y="51" width="10" height="15" rx="5" />
      </Part>
      <Part className="paw" around={[70, 56]} {...ROUND}>
        <rect x="64" y="27" width="12" height="31" rx="6" fill={paws} {...EDGE} />
        <circle cx="70" cy="33.5" r="3.2" fill={BLUSH} />
      </Part>
      {NECK[look.wear] && (
        <Part className="neck" around={[50, 50]} {...ROUND}>
          {NECK[look.wear]}
        </Part>
      )}
      <span className="head">
        {EARS[look.ears]}
        <Part {...ROUND}>
          <path d={HEAD} fill={SHADE} />
          <path d={LIT} />
          {FACES[look.coat]}
        </Part>
        {look.ears === 'floppy' && FLOPPY}
        <span className="face">
          <Part {...ROUND}>
            <ellipse cx="28.5" cy="42" rx="5.4" ry="3.5" fill={BLUSH} />
            <ellipse cx="76" cy="41.5" rx="4.4" ry="3.2" fill={BLUSH} />
          </Part>
          <Part className="open" around={[53, BLINKS[look.eyes]]} {...ROUND} fill={INK}>
            {EYES[look.eyes]}
          </Part>
          <Part {...ROUND}>
            <g fill="none" stroke={INK} strokeWidth="3.2">
              {Object.entries(look.eyes === 'one' ? ONE : TWO).map(([eyes, d]) => (
                <path key={eyes} className={eyes} d={d} />
              ))}
            </g>
            {MOUTHS}
          </Part>
          <Part className="yawn" around={[53.4, 47.6]}>
            <ellipse cx="53.4" cy="47.6" rx="5.2" ry="5.8" fill={INK} />
            <ellipse cx="53.4" cy="50.6" rx="3.4" ry="2.4" fill="#ff7f8f" />
          </Part>
          <Part className="bubble" around={[55, 41]}>
            <circle cx="61" cy="43" r="6.5" fill="#bfe6f7" />
          </Part>
          {look.eyes !== 'one' && (
            <Part>
              <ellipse cx="53.4" cy="40" rx="2.8" ry="2" fill={INK} />
            </Part>
          )}
        </span>
        {WORN[look.wear] && <Part {...ROUND}>{WORN[look.wear]}</Part>}
      </span>
    </span>
  );
}
