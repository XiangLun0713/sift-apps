import type { ReactNode } from 'react';
import { INK } from './brush';
import type { Sign } from './jobs';
import { Part } from './Part';

/** The things it can hold, around the middle of the hand. Each has a shape of its own, so the colour is never all that tells them apart. */
const THINGS: Record<Sign['about'], ReactNode> = {
  // A letter.
  reviews: (
    <>
      <rect x="-13" y="-10" width="26" height="20" rx="3.5" />
      <path d="M-12-8L0-1L12-8" fill="none" />
    </>
  ),
  // A flag.
  own: (
    <>
      <path d="M-11 15V-11" strokeWidth="3.4" />
      <path d="M-11-11H13L9-1L13 9H-11Z" />
    </>
  ),
  // A split card.
  clashes: (
    <>
      <path d="M-14-9H-2L2-3L-3 2L1 10H-14Z" />
      <path d="M2-10H14V9H5L1 2L6-3Z" />
    </>
  ),
};
const COLOURS = { plain: ['#fffaf0', INK], bad: ['#c8382c', '#fff'], good: ['#2f7d4f', '#fff'] } as const;
/** Where the number stands on each. */
const AT: Record<Sign['about'], [x: number, y: number]> = { reviews: [0, 8], own: [0, 3.5], clashes: [0, 4.5] };

/** Fills the crack behind the number, or it could not be read. */
const EDGE = { stroke: COLOURS.bad[0], strokeWidth: 3.5, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

/** What a pet with a job holds up: how many wait. It is said in words when you press the pet. */
export function SignArt({ sign: { about, count, is } }: { sign: Sign }) {
  const [paper, ink] = COLOURS[is];
  const [x, y] = AT[about];
  return (
    <Part className="sign" around={[79, 58]}>
      <g transform="translate(79 58)">
        <g fill={paper} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          {THINGS[about]}
        </g>
        <text
          x={x}
          y={y}
          textAnchor="middle"
          fill={ink}
          fontSize="12.5"
          fontWeight="800"
          {...(about === 'clashes' && EDGE)}
        >
          {count > 99 ? '99' : count}
        </text>
      </g>
    </Part>
  );
}
